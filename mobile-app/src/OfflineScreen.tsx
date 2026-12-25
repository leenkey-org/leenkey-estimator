import { Pressable, StyleSheet, Text, View } from "react-native";

// Shown when the site cannot be reached. Its texts follow the editorial rules
// of the site (« nous »).

export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.screen} accessibilityViewIsModal>
      <View style={styles.content}>
        <Text style={styles.title} accessibilityRole="header">
          Connexion impossible
        </Text>
        <Text style={styles.text}>
          Nous n'arrivons pas à joindre Leenkey. Vérifiez votre connexion à internet, puis
          réessayez.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>Réessayer</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#020D21",
  },
  content: { maxWidth: 340, alignItems: "center" },
  title: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    marginBottom: 12,
    textAlign: "center",
  },
  text: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 24,
    textAlign: "center",
  },
  button: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 28,
    borderRadius: 999,
    backgroundColor: "#2563EB",
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
});
