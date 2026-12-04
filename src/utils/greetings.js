const KINDS = {
  welcome: { enabledKey: 'welcome', textKey: 'welcomeText', label: 'boas-vindas' },
  leave: { enabledKey: 'leave', textKey: 'leaveText', label: 'saída' }
};

function kindOf(kind) {
  return KINDS[kind] || KINDS.welcome;
}

export async function setGreetingEnabled(groupDoc, kind, enabled) {
  const { enabledKey } = kindOf(kind);
  await groupDoc.update(doc => { doc[enabledKey] = enabled; });
  return kindOf(kind).label;
}

export async function setGreetingText(groupDoc, kind, text) {
  const { enabledKey, textKey, label } = kindOf(kind);
  await groupDoc.update(doc => {
    doc[textKey] = text;
    doc[enabledKey] = true;
  });
  return label;
}

export async function readGreeting(groupDoc, kind) {
  const { enabledKey, textKey } = kindOf(kind);
  const doc = await groupDoc.read();
  return { enabled: Boolean(doc[enabledKey]), text: doc[textKey] || '' };
}

export default { setGreetingEnabled, setGreetingText, readGreeting };
