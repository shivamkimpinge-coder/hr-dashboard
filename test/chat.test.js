import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conversationName, dateLabel, mergeConversations, mergeMessages, messagePreview, receiptFor } from '../src/components/Chat/chatUtils.js'

test('REST responses and live events merge once, in sequence, and retain the latest revision', () => {
  const original = { _id: 'second', sequence: 2, revision: 0, text: 'Original' }
  const edited = { ...original, revision: 1, text: 'Edited' }
  const deleted = { ...original, revision: 2, text: '', deletedAt: '2025-01-02' }
  const older = { _id: 'first', sequence: 1, revision: 0 }
  assert.deepEqual(mergeMessages([original], [older, edited, original, deleted]), [older, deleted])
  assert.equal(messagePreview(deleted), 'Message deleted')
  assert.equal(messagePreview({ type: 'attachment' }), 'Attachment')
})

test('conversation activity resorts recent items and retains group and direct labels', () => {
  const earlier = { _id: 'earlier', type: 'group', name: 'Planning', lastActivityAt: '2025-02-01' }
  const later = { _id: 'later', type: 'direct', lastActivityAt: '2025-02-03',
    participants: [{ userId: 'me' }, { userId: 'coworker', profile: { name: 'Asha' } }] }
  assert.deepEqual(mergeConversations([earlier], [later]).map((row) => conversationName(row, 'me')), ['Asha', 'Planning'])
  assert.equal(mergeConversations([earlier, later], [{ ...earlier, lastActivityAt: '2025-02-04' }])[0]._id, earlier._id)
})

test('receipts use the intended group audience and ignore people who joined later', () => {
  const message = { senderId: 'me', sequence: 5 }
  const readers = [{ userId: 'me', joinedAfter: 0 }, { userId: 'early', joinedAfter: 0, readThrough: 6, deliveredThrough: 6 }]
  const late = { userId: 'late', joinedAfter: 5, readThrough: 0, deliveredThrough: 0 }
  assert.equal(receiptFor([...readers, late], message), 'Read')
  const eligible = { ...late, joinedAfter: 4 }
  assert.equal(receiptFor([...readers, eligible], message), 'Sent')
  assert.equal(receiptFor([...readers, { ...eligible, deliveredThrough: 5 }], message), 'Delivered')
})

test('date separators follow the local calendar across a year boundary', () => {
  const today = new Date(2025, 0, 1, 12)
  assert.equal(dateLabel(new Date(2025, 0, 1, 1), today), 'Today')
  assert.equal(dateLabel(new Date(2024, 11, 31, 21), today), 'Yesterday')
})
