const assert = require('node:assert/strict')
const quiz = require('../miniapps/wechat-native/data/quiz')

// Dating branch -> direct pace -> direct follow-up -> wine + livehouse inline follow-ups
let a = {}
assert.equal(quiz.flow(a)[2].id, 'pace')
assert.equal(quiz.flow(a)[2].options[0].v, 'direct')
a = quiz.answer(a, 'intent', 'serious')
a = quiz.answer(a, 'energy', 'go')
a = quiz.answer(a, 'pace', 'direct')
assert.equal(quiz.flow(a)[3].follow, true)
assert.equal(quiz.flow(a)[3].options[0].v, 'direct2')
assert.equal(quiz.complete(a), false)
a = quiz.answer(a, 'follow', 'direct2')
a = quiz.toggleInterest(a, 'wine')
assert.equal(quiz.interestsReady(a), false)
a = { ...a, sub_wine: 'tipsy' }
assert.equal(quiz.complete(a), true)
const d = quiz.derived(a)
assert.match(d.bio, /直球选手/)
assert.match(d.bio, /微醺即停/)
assert.ok(d.bio.length <= 70)
assert.deepEqual(d.topics, ['咖啡'])
assert.ok(d.tags.includes('双向直球'))

// Switching intent clears downstream pace/follow-up and routes to friend branch
a = quiz.answer(a, 'intent', 'friend')
assert.equal(a.pace, undefined)
assert.equal(a.follow, undefined)
assert.equal(quiz.flow(a)[2].options[0].v, 'banter')
a = quiz.answer(a, 'pace', 'banter')
assert.equal(quiz.flow(a)[3].options[0].v, 'host')

// Slow pace branch clears follow-up when changed
a = quiz.answer(a, 'intent', 'spark')
a = quiz.answer(a, 'pace', 'slow')
assert.equal(quiz.flow(a)[3].options[0].v, 'offline')
a = quiz.answer(a, 'follow', 'daily')
a = quiz.answer(a, 'pace', 'flow')
assert.equal(a.follow, undefined)

// Max 2 interests, removing an interest clears its sub-answer
a = quiz.toggleInterest(a, 'live')
a = quiz.toggleInterest(a, 'art')
assert.deepEqual(a.interests, ['live', 'art'])
a = { ...a, sub_live: 'indie' }
a = quiz.toggleInterest(a, 'live')
assert.equal(a.sub_live, undefined)
assert.deepEqual(a.interests, ['art'])
console.log('PASS adaptive quiz: dating/friend split, dynamic follow-ups, stale branch cleanup, max-2 interests, inline sub-prefs, tags & auto-bio')
