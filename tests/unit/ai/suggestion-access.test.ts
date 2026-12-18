import { beforeEach, describe, expect, it, vi } from "vitest";

// L1-29: who gets a suggestion, and in which order its steps run. The
// conversation must be a listing conversation of the seller, open; the
// property theirs; the limit of the day counted once the access is checked
// and before any costly read (the messages, the search of the FAQ, the
// model); nothing shown when the log fails or the text breaks a rule. The
// SQL is tested in supabase/tests/rls_ai_suggestions.sql, the screens in
// tests/e2e/assistant-suggestions.spec.ts.

type Step =
  | "conversation"
  | "quota"
  | "messages"
  | "own"
  | "property"
  | "documents"
  | "buyer"
  | "knowledge"
  | "open"
  | "log"
  | "model";

const mocks = vi.hoisted(() => ({
  steps: [] as string[],
  profile: null as { id: string; firstName: string | null; roles: string[] } | null,
  missing: [] as string[],
  conversation: null as Record<string, unknown> | null,
  property: null as Record<string, unknown> | null,
  quota: { ok: true } as { ok: true } | { ok: false; error: "quota"; limit: number },
  rows: [] as { sender_id: string; body: string; kind: string; created_at: string }[],
  /** The last message the seller wrote themselves in the conversation. */
  own: [] as { created_at: string }[],
  /** The documents of the sale file of the property, as its seller reads them. */
  documents: { ok: true, data: [] } as { ok: true; data: unknown[] } | { ok: false },
  /** The buyer of the conversation, as the seller reads it. */
  buyer: "5eed0000-0000-4000-8000-00000000000d" as string | null,
  /** What the model was asked. */
  asked: "",
  answerLogged: "ok" as "ok" | "failed",
  modelText: "Bonjour, je vérifie ce point et je reviens vers vous.",
}));

vi.mock("server-only", () => ({}));
vi.mock("@/core/auth/session", () => ({
  getProfile: async () => mocks.profile,
  missingAcceptances: async () => mocks.missing,
}));
vi.mock("@/leenkey/messaging/queries", () => ({
  getConversation: async () => {
    mocks.steps.push("conversation");
    return { ok: true, data: mocks.conversation };
  },
}));
vi.mock("@/leenkey/ai/seller-data", () => ({
  sellerPropertyById: async () => {
    mocks.steps.push("property");
    return { ok: true, data: mocks.property };
  },
  PROPERTY_NOT_FOUND: "No property of this seller has this id. Call get_my_properties.",
}));
vi.mock("@/leenkey/ai/assistant", () => ({
  // The count of the account (no paid property).
  counterFor: async () => ({ kind: "account" }),
  consumeQuota: async () => {
    mocks.steps.push("quota");
    return mocks.quota;
  },
}));
vi.mock("@/leenkey/ai/property-knowledge-data", () => ({
  sellerKnowledgeDocuments: async () => {
    mocks.steps.push("documents");
    return mocks.documents;
  },
}));
vi.mock("@/core/ai/knowledge", () => ({
  KNOWLEDGE_QUERY_MAX: 500,
  searchKnowledge: async () => {
    mocks.steps.push("knowledge");
    return { ok: true, data: [] };
  },
}));
vi.mock("@/core/ai/log", () => ({
  openConversation: async () => {
    mocks.steps.push("open");
    return "log-1";
  },
  logRequest: async () => {
    mocks.steps.push("log");
    return "ok";
  },
  logAnswer: async () => mocks.answerLogged,
}));
vi.mock("@/core/ai/client", () => ({
  isAiConfigured: () => true,
  isAiMock: () => true,
  createModelMessage: async () => {
    throw new Error("the API is never called in a test");
  },
}));
vi.mock("@/leenkey/ai/mock", () => ({
  mockText: () => async (request: { messages: { content: unknown }[] }) => {
    mocks.steps.push("model");
    mocks.asked = String(request.messages[0]?.content ?? "");
    return {
      id: "msg",
      type: "message",
      role: "assistant",
      model: "mock",
      content: [{ type: "text", text: mocks.modelText, citations: null }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from() {
      // The messages of the conversation, or the last one of the seller alone.
      let own = false;
      const chain = {
        select: () => chain,
        eq: (column: string) => {
          if (column === "sender_id") own = true;
          return chain;
        },
        order: () => chain,
        // The buyer of the conversation (conversations.buyer_id).
        maybeSingle: async () => {
          mocks.steps.push("buyer");
          return mocks.buyer
            ? { data: { buyer_id: mocks.buyer }, error: null }
            : { data: null, error: { code: "XX000" } };
        },
        limit: async () => {
          mocks.steps.push(own ? "own" : "messages");
          return { data: own ? [...mocks.own] : [...mocks.rows], error: null };
        },
      };
      return chain;
    },
  }),
}));

const { suggestReply, draftListingDescription } = await import("@/leenkey/ai/suggestions");
const { GREETING_FIRST, GREETING_FOLLOW_UP } = await import("@/leenkey/ai/reply-greeting");
const { suggestReplyAction, draftDescriptionAction } = await import("@/leenkey/ai/actions");
const { draftListingDescriptionTool } =
  await import("@/leenkey/ai/tools/draft-listing-description");

const CONVERSATION = "5eed2000-0000-4000-8000-000000000018";
const PROPERTY = "5eed1000-0000-4000-8000-000000000008";
const seller = {
  id: "5eed0000-0000-4000-8000-00000000000b",
  firstName: "Bruno",
  roles: ["seller"],
};
const buyerId = "5eed0000-0000-4000-8000-00000000000d";

const property = {
  id: PROPERTY,
  address: {
    line: "9 impasse des Vergers",
    postalCode: "91700",
    city: "Sainte-Geneviève-des-Bois",
  },
  characteristics: {
    type: "maison",
    surfaceM2: 135,
    carrezM2: null,
    rooms: 6,
    bedrooms: 4,
    floor: null,
    floorsTotal: null,
    buildYear: 2004,
    isNewBuild: false,
    dpe: "C",
    ges: "B",
    heating: "Pompe à chaleur",
    features: ["garden"],
    coOwnership: false,
    chargesMonthlyEuros: null,
    propertyTaxYearlyEuros: null,
    coproLots: null,
    dpeExempt: false,
    dpeExemptionReason: null,
    dpeDate: null,
    energyCostMinEuros: null,
    energyCostMaxEuros: null,
    energyPriceYear: null,
    dpeNumber: null,
    dpeKind: "logement",
    energyKwhM2Year: null,
    gesKgM2Year: null,
  },
  orientation: null,
  listingStatus: "published",
  listing: null,
  estimation: null,
  fromEstimation: null,
  coverPath: null,
  createdAt: "2026-10-01T08:00:00Z",
};

const steps = () => mocks.steps as Step[];

beforeEach(() => {
  mocks.steps.length = 0;
  mocks.profile = seller;
  mocks.missing = [];
  mocks.conversation = {
    id: CONVERSATION,
    kind: "listing",
    role: "seller",
    propertyId: PROPERTY,
    listingId: "5eed1000-0000-4000-8000-0000000000f8",
    closed: false,
    counterpartFirstName: "David",
  };
  mocks.property = property;
  mocks.quota = { ok: true };
  mocks.rows = [
    {
      sender_id: buyerId,
      body: "Serait-il possible de la visiter ?",
      kind: "text",
      created_at: "2026-10-31T14:47:00Z",
    },
  ];
  mocks.own = [];
  mocks.documents = { ok: true, data: [] };
  mocks.buyer = buyerId;
  mocks.asked = "";
  mocks.answerLogged = "ok";
  mocks.modelText =
    "<reponse>Bonjour, je vérifie ce point et je reviens vers vous.</reponse>\n<sources></sources>";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a reply suggested", () => {
  it("for the seller of the conversation: counted first, then read, then written and logged", async () => {
    expect(await suggestReply(seller, CONVERSATION)).toEqual({
      ok: true,
      data: {
        text: "Bonjour, je vérifie ce point et je reviens vers vous.",
        sources: { labels: [], notShared: [], givenNotShared: [] },
        note: null,
      },
    });
    expect(steps()).toEqual([
      "conversation",
      "quota",
      "messages",
      "own",
      "property",
      "documents",
      "buyer",
      "knowledge",
      "open",
      "log",
      "model",
    ]);
    // The seller never wrote: the first message of the day.
    expect(mocks.asked).toContain(GREETING_FIRST);
    expect(mocks.asked).not.toContain(GREETING_FOLLOW_UP);
  });

  // Asked by Cédric on 2026-11-26: « Bonjour » at the first message of the day only.
  it("says whether the seller already wrote to this buyer today, from their own last message", async () => {
    mocks.own = [{ created_at: new Date().toISOString() }];
    await suggestReply(seller, CONVERSATION);
    expect(mocks.asked).toContain(GREETING_FOLLOW_UP);
    expect(mocks.asked).not.toContain(GREETING_FIRST);
    // Two days ago: a first message again.
    mocks.own = [{ created_at: new Date(Date.now() - 2 * 86_400_000).toISOString() }];
    await suggestReply(seller, CONVERSATION);
    expect(mocks.asked).toContain(GREETING_FIRST);
    expect(mocks.asked).not.toContain(GREETING_FOLLOW_UP);
  });

  // Asked by Cédric on 2026-11-26 (DECISIONS.md 2026-11-27): the reply is
  // written from what is known of the property, and says where it comes from.
  describe("with the documents of the sale file", () => {
    const analysis = {
      type_detected: "appel_charges",
      date: "2026-09-30",
      key_facts: [{ label: "Montant appelé", value: "450 € par trimestre" }],
      points_of_attention: [],
      summary_seller: "Appel de charges du 4e trimestre 2026.",
      summary_buyer: "Appel de charges du 4e trimestre 2026.",
      public_facts: {},
      quality: "ok",
      quality_note: null,
    };
    const document = (over: Record<string, unknown> = {}) => ({
      id: "d0c00000-0000-4000-8000-000000000001",
      propertyId: PROPERTY,
      type: "appel_charges",
      title: "Appel T4",
      createdAt: "2026-11-12T09:00:00Z",
      covers: [],
      sharedWith: [],
      analysis,
      ...over,
    });

    it("the model reads the knowledge of the property; the sources shown are our labels", async () => {
      mocks.documents = { ok: true, data: [document({ sharedWith: [buyerId] })] };
      mocks.modelText =
        "<reponse>Bonjour David, d'après l'appel de charges que j'ai déposé, elles sont de 450 € par trimestre.</reponse>\n<sources>D1, A, D9</sources>";
      const result = await suggestReply(seller, CONVERSATION);
      expect(mocks.asked.startsWith("<connaissance_du_bien>")).toBe(true);
      expect(mocks.asked).toContain('source="Appel de charges déposé le 12/11/2026"');
      expect(mocks.asked).toContain("Fait relevé : Montant appelé : 450 € par trimestre");
      expect(result).toEqual({
        ok: true,
        data: {
          text: "Bonjour David, d'après l'appel de charges que j'ai déposé, elles sont de 450 € par trimestre.",
          // D9 is no source of this property; the labels are written here, in the order of the knowledge.
          sources: {
            labels: ["vos déclarations (annonce)", "Appel de charges déposé le 12/11/2026"],
            notShared: [],
            givenNotShared: [],
          },
          note: null,
        },
      });
    });

    it("a document the buyer cannot read is said so to the seller", async () => {
      mocks.documents = { ok: true, data: [document()] };
      mocks.modelText =
        "<reponse>Elles sont de 450 € par trimestre.</reponse><sources>D1</sources>";
      const result = await suggestReply(seller, CONVERSATION);
      expect(result.ok && result.data.sources).toEqual({
        labels: ["Appel de charges déposé le 12/11/2026"],
        notShared: ["Appel de charges déposé le 12/11/2026"],
        givenNotShared: ["Appel de charges déposé le 12/11/2026"],
      });
      // Not cited, its content given all the same: the seller is told.
      mocks.modelText = "<reponse>Je vérifie ce point.</reponse><sources>A</sources>";
      const uncited = await suggestReply(seller, CONVERSATION);
      expect(uncited.ok && uncited.data.sources).toEqual({
        labels: ["vos déclarations (annonce)"],
        notShared: [],
        givenNotShared: ["Appel de charges déposé le 12/11/2026"],
      });
      // The buyer of the conversation could not be read: no warning either way.
      mocks.buyer = null;
      const unknown = await suggestReply(seller, CONVERSATION);
      expect(unknown.ok && unknown.data.sources?.notShared).toEqual([]);
      expect(unknown.ok && unknown.data.sources?.givenNotShared).toEqual([]);
    });

    it("the note for the seller comes apart: never in the text to send", async () => {
      mocks.modelText =
        "<reponse>Bonjour David, je vérifie ce point et je reviens vers vous.</reponse>\n<sources></sources>\n<note_vendeur>Le montant de la taxe foncière n'est ni dans votre annonce ni dans vos documents.</note_vendeur>";
      const result = await suggestReply(seller, CONVERSATION);
      expect(result).toEqual({
        ok: true,
        data: {
          text: "Bonjour David, je vérifie ce point et je reviens vers vous.",
          sources: { labels: [], notShared: [], givenNotShared: [] },
          note: "Le montant de la taxe foncière n'est ni dans votre annonce ni dans vos documents.",
        },
      });
      // A note inside the message: nothing is shown rather than a note sent to the buyer.
      mocks.modelText =
        "<reponse>Je vérifie. <note_vendeur>Vous n'avez pas ce document.</note_vendeur></reponse>";
      expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "unavailable" });
      // In plain text, without the tags the prompt asks for: nothing either.
      mocks.modelText = "Bonjour David, je vérifie ce point.";
      expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "unavailable" });
    });

    it("documents that cannot be read: the declarations alone, the reply still comes", async () => {
      mocks.documents = { ok: false };
      const result = await suggestReply(seller, CONVERSATION);
      expect(result.ok).toBe(true);
      expect(mocks.asked).toContain("<declarations ");
      expect(mocks.asked).not.toContain("<document ");
    });
  });

  it("never for the buyer, a conversation of someone else or the adviser's: nothing counted", async () => {
    mocks.conversation = { ...mocks.conversation, role: "buyer" };
    expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "not_found" });
    mocks.conversation = null;
    expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "not_found" });
    // Nor the conversation with the adviser, though it has a listing (L1-34).
    mocks.conversation = {
      id: CONVERSATION,
      kind: "advisor",
      role: "seller",
      propertyId: PROPERTY,
      listingId: "5eed1000-0000-4000-8000-0000000000f8",
      closed: false,
      counterpartFirstName: null,
    };
    expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "not_found" });
    expect(steps()).toEqual(["conversation", "conversation", "conversation"]);
  });

  it("a closed conversation: nothing to answer, nothing counted", async () => {
    mocks.conversation = { ...mocks.conversation, closed: true };
    expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "nothing" });
    expect(steps()).not.toContain("quota");
  });

  it("the limit of the day reached: no read, no log, no call of the model", async () => {
    mocks.quota = { ok: false, error: "quota", limit: 30 };
    expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "quota" });
    expect(steps()).toEqual(["conversation", "quota"]);
  });

  it("the seller wrote last: nothing to answer", async () => {
    mocks.rows = [{ ...mocks.rows[0], sender_id: seller.id }];
    expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "nothing" });
    expect(steps()).not.toContain("model");
  });

  it("the answer not logged: not shown", async () => {
    mocks.answerLogged = "failed";
    expect(await suggestReply(seller, CONVERSATION)).toEqual({ ok: false, error: "unavailable" });
  });

  it("a text with a phone number, an email or « Prix ferme »: never shown", async () => {
    for (const text of [
      "Appelez-moi au 06 12 34 56 78.",
      "Écrivez-moi : bruno@example.com.",
      "Le prix ferme est de 489 000 €.",
    ]) {
      mocks.modelText = text;
      expect(await suggestReply(seller, CONVERSATION)).toEqual({
        ok: false,
        error: "unavailable",
      });
    }
  });
});

describe("a description drafted", () => {
  it("for a property of the seller: checked, counted, written", async () => {
    mocks.modelText = "Maison de 135 m² avec jardin.";
    expect(
      await draftListingDescription({ profile: seller, propertyId: PROPERTY, notes: "" }),
    ).toEqual({
      ok: true,
      data: { text: "Maison de 135 m² avec jardin." },
    });
    expect(steps()).toEqual(["property", "quota", "open", "log", "model"]);
  });

  it("never for a property of someone else: nothing counted", async () => {
    mocks.property = null;
    expect(
      await draftListingDescription({ profile: seller, propertyId: PROPERTY, notes: "" }),
    ).toEqual({
      ok: false,
      error: "not_found",
    });
    expect(steps()).toEqual(["property"]);
  });

  it("within the assistant: each call counted, what the model reads when it cannot", async () => {
    const ctx = {
      profileId: seller.id,
      roles: ["seller"],
      context: "seller" as const,
      stepCode: null,
    };
    mocks.modelText = "Maison de 135 m² avec jardin.";
    expect(
      await draftListingDescriptionTool.execute({ propertyId: PROPERTY, notes: "" }, ctx),
    ).toEqual({
      description: "Maison de 135 m² avec jardin.",
    });
    expect(steps()).toContain("quota");
    mocks.quota = { ok: false, error: "quota", limit: 30 };
    expect(
      await draftListingDescriptionTool.execute({ propertyId: PROPERTY, notes: "" }, ctx),
    ).toEqual({
      error: "The daily limit of the assistant is reached: no description written.",
    });
    mocks.property = null;
    expect(
      await draftListingDescriptionTool.execute({ propertyId: PROPERTY, notes: "" }, ctx),
    ).toEqual({
      error: "No property of this seller has this id. Call get_my_properties.",
    });
  });
});

describe("the actions", () => {
  it("a session, the conditions accepted, the seller role, an input checked", async () => {
    expect(await suggestReplyAction({ conversationId: "x" })).toEqual({
      ok: false,
      error: "invalid",
    });
    mocks.profile = null;
    expect(await suggestReplyAction({ conversationId: CONVERSATION })).toEqual({
      ok: false,
      error: "auth",
    });
    mocks.profile = seller;
    mocks.missing = ["cgu"];
    expect(await draftDescriptionAction({ propertyId: PROPERTY, notes: "" })).toEqual({
      ok: false,
      error: "conditions",
    });
    mocks.missing = [];
    mocks.profile = { id: buyerId, firstName: "David", roles: ["buyer"] };
    expect(await suggestReplyAction({ conversationId: CONVERSATION })).toEqual({
      ok: false,
      error: "not_found",
    });
    expect(steps()).toEqual([]);
  });
});
