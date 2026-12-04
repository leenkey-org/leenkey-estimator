-- DECISIONS.md 2026-12-04: the team deletes a card of the FAQ of the
-- assistant from the back office (admin_knowledge_delete, written in
-- audit_log with its question). No other account deletes a card, neither by
-- the function nor by the table.
begin;
\ir _helpers.psql
select plan(19);
\ir _plan.psql

reset role;
insert into knowledge_base (audience, category, question, answer, source_file)
values ('seller', 'Tests suppression', 'Question à supprimer ?', 'Réponse.', 'faq-delete-test.md')
returning id as card \gset

\set who seller_a
\ir _as.psql
select throws_ok(format('select admin_knowledge_delete(%L)', :'card'), '42501', null,
                 'seller_a: never deletes a card by the function');
select lives_ok(format('delete from knowledge_base where id = %L', :'card'),
                'seller_a: a delete in the table reaches no row');

\set who seller_b
\ir _as.psql
select throws_ok(format('select admin_knowledge_delete(%L)', :'card'), '42501', null,
                 'seller_b: never deletes a card by the function');
select lives_ok(format('delete from knowledge_base where id = %L', :'card'),
                'seller_b: a delete in the table reaches no row');

\set who buyer_c
\ir _as.psql
select throws_ok(format('select admin_knowledge_delete(%L)', :'card'), '42501', null,
                 'buyer_c: never deletes a card by the function');
select lives_ok(format('delete from knowledge_base where id = %L', :'card'),
                'buyer_c: a delete in the table reaches no row');

\set who buyer_d
\ir _as.psql
select throws_ok(format('select admin_knowledge_delete(%L)', :'card'), '42501', null,
                 'buyer_d: never deletes a card by the function');
select lives_ok(format('delete from knowledge_base where id = %L', :'card'),
                'buyer_d: a delete in the table reaches no row');

\set who anon
\ir _as.psql
select throws_ok(format('select admin_knowledge_delete(%L)', :'card'), '42501', null,
                 'anon: never deletes a card by the function');
select throws_ok(format('delete from knowledge_base where id = %L', :'card'), '42501', null,
                 'anon: never deletes in the table');

reset role;
select is((select count(*)::int from knowledge_base where id = :'card'), 1,
          'the card is still there after the attempts of the other accounts');
select is((select count(*)::int from audit_log where action = 'knowledge.deleted'
           and entity_id = :'card'), 0, 'nothing written in audit_log by the refused attempts');

\set who admin
\ir _as.psql
select lives_ok(format('select admin_knowledge_delete(%L)', :'card'), 'admin: deletes the card');
select is((select count(*)::int from knowledge_base where id = :'card'), 0,
          'admin: the card is gone');
select is((select meta ->> 'question' from audit_log where action = 'knowledge.deleted'
           and entity = 'knowledge_base' and entity_id = :'card'),
          'Question à supprimer ?', 'admin: the deletion written in audit_log with its question');
select is((select actor_id from audit_log where action = 'knowledge.deleted'
           and entity_id = :'card'), tests.uid('admin'), 'admin: the author of the deletion is kept');
select throws_ok(format('select admin_knowledge_delete(%L)', :'card'), 'P0002', null,
                 'admin: a card already deleted is reported');
select is((select count(*)::int from audit_log where action = 'knowledge.deleted'
           and entity_id = :'card'), 1, 'admin: a failed deletion writes nothing more');
select throws_ok('select admin_knowledge_delete(null)', 'P0002', null,
                 'admin: no card, nothing deleted');

select * from finish();
rollback;
