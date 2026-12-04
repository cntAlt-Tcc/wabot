import test from 'node:test';
import assert from 'node:assert/strict';
import { readGreeting, setGreetingEnabled, setGreetingText } from '../src/utils/greetings.js';

function fakeGroupDoc(initial = {}) {
  let doc = { ...initial };
  return {
    read: async () => ({ ...doc }),
    update: async mutator => { mutator(doc); return doc; },
    current: () => doc
  };
}

test('bvon/bvoff ligam e desligam as boas-vindas', async () => {
  const groupDoc = fakeGroupDoc({ welcome: false });

  await setGreetingEnabled(groupDoc, 'welcome', true);
  assert.equal((await readGreeting(groupDoc, 'welcome')).enabled, true);

  await setGreetingEnabled(groupDoc, 'welcome', false);
  assert.equal((await readGreeting(groupDoc, 'welcome')).enabled, false);
});

test('bvtexto salva o texto e já ativa a mensagem', async () => {
  const groupDoc = fakeGroupDoc({ welcome: false, welcomeText: '' });

  await setGreetingText(groupDoc, 'welcome', 'Olá {nome}, bem-vindo ao {grupo}!');

  const state = await readGreeting(groupDoc, 'welcome');
  assert.equal(state.enabled, true);
  assert.equal(state.text, 'Olá {nome}, bem-vindo ao {grupo}!');
});

test('saidaon/saidaoff usam as chaves de saída, sem mexer nas de entrada', async () => {
  const groupDoc = fakeGroupDoc({ welcome: true, leave: false });

  await setGreetingText(groupDoc, 'leave', 'Até mais {nome}!');
  await setGreetingEnabled(groupDoc, 'leave', true);

  assert.deepEqual(await readGreeting(groupDoc, 'leave'), { enabled: true, text: 'Até mais {nome}!' });
  assert.equal((await readGreeting(groupDoc, 'welcome')).enabled, true);
});
