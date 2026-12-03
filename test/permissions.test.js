import test from 'node:test';
import assert from 'node:assert/strict';
import { isOwner, isGroupAdmin, isBotAdmin, isGroupOwner } from '../src/utils/permissions.js';

const settings = { ownerNumbers: ['5511999999999'], ownerLids: ['999999999999'] };

const metadata = {
  participants: [
    { id: '5511911111111@s.whatsapp.net', admin: 'admin' },
    { id: '5511922222222@s.whatsapp.net', admin: 'superadmin' },
    { id: '5511933333333@s.whatsapp.net', admin: null }
  ]
};

test('reconhece o dono pelo telefone', () => {
  assert.equal(isOwner(settings, { phones: ['5511999999999'], lids: [] }), true);
});

test('reconhece o dono pelo LID', () => {
  assert.equal(isOwner(settings, { phones: [], lids: ['999999999999'] }), true);
});

test('não reconhece dono desconhecido', () => {
  assert.equal(isOwner(settings, { phones: ['5511000000000'], lids: ['1'] }), false);
});

test('identifica administrador e dono do grupo', () => {
  assert.equal(isGroupAdmin(metadata, { phones: ['5511911111111'], lids: [] }), true);
  assert.equal(isGroupOwner(metadata, { phones: ['5511922222222'], lids: [] }), true);
  assert.equal(isGroupAdmin(metadata, { phones: ['5511933333333'], lids: [] }), false);
});

test('identifica se o próprio bot é admin', () => {
  assert.equal(isBotAdmin(metadata, '5511911111111@s.whatsapp.net'), true);
  assert.equal(isBotAdmin(metadata, '5511933333333@s.whatsapp.net'), false);
});
