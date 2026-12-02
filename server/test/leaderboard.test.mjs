import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getKolkataMonthKeys,
  sanitizeLeaderboardEntries,
} from '../dist/modules/leaderboard/leaderboard.service.js';
import {
  claimRewardSchema,
  finalizeLeaderboardMonthSchema,
} from '../dist/modules/leaderboard/leaderboard.validation.js';

test('sanitizeLeaderboardEntries preserves rank order and never exposes complaint counts', () => {
  const entries = sanitizeLeaderboardEntries(
    [
      { citizen_id: 'c1', name: 'Asha', avatar_url: null, rank: '1' },
      { citizen_id: 'c2', name: 'Charan', avatar_url: 'https://example.com/a.png', rank: '2' },
    ],
    'c2'
  );

  assert.equal(entries.length, 2);
  assert.deepEqual(Object.keys(entries[0]).sort(), [
    'avatarUrl',
    'citizenId',
    'isCurrentUser',
    'name',
    'rank',
  ]);
  assert.equal(entries[0].rank, 1);
  assert.equal(entries[0].isCurrentUser, false);
  assert.equal(entries[1].rank, 2);
  assert.equal(entries[1].isCurrentUser, true);
});

test('getKolkataMonthKeys rolls over January to previous December cleanly', () => {
  const jan = getKolkataMonthKeys(new Date('2026-01-15T10:00:00Z'));
  assert.equal(jan.currentMonth, '2026-01');
  assert.equal(jan.previousMonth, '2025-12');
});

test('validates monthly cash prize claim payload', () => {
  const ok = claimRewardSchema.parse({
    rewardMonth: '2026-11',
    payoutDetails: 'charan@okaxis',
  });
  assert.equal(ok.rewardMonth, '2026-11');

  assert.throws(() =>
    claimRewardSchema.parse({
      rewardMonth: '2026-13',
      payoutDetails: 'charan@okaxis',
    })
  );
  assert.throws(() =>
    claimRewardSchema.parse({
      rewardMonth: '2026-11',
      payoutDetails: 'ab',
    })
  );

  const finalize = finalizeLeaderboardMonthSchema.parse({ rewardMonth: '2026-12' });
  assert.equal(finalize.rewardMonth, '2026-12');
});
