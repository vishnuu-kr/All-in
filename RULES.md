# All In · game plan

A home-game companion for poker with physical cards and integer play chips. Players deal physical cards and can choose winners manually or enter the board and live hands for automatic evaluation at showdown.

## Decisions from existing apps

- [Chips of Fury](https://chipsoffury.com/virtual-poker-chips/) automates the blinds and pot math while people choose the winner.
- [Poker Chips Royale](https://pokerchipsroyale.com/) and [PokerPro](https://pokerpro.tools/tools/virtual-poker-chips) illustrate shared tracking. Keep the complete game on one device.
- [EasyPoker](https://easy.poker/iphone-duo-poker-app/) illustrates a foldable table. Keep the table above the chip controls.

## State and transitions

1. Seat at least two funded players clockwise, no hard seat limit. Players may use a common starting balance or different balances. Choose first dealer, positive small and larger big blind. Chip denominations are shortcuts, and the unit of account is one. No cash or accounts.
2. Post up to the available stack immediately. A short big blind does not change the normal bring-in. Start clockwise after the big blind. Heads up, the button posts small and goes first before the flop, last thereafter. Each new hand moves the big blind to the next funded seat, then assigns the small blind and button behind it. This keeps the big blind in order through eliminations and rebuys.
3. Each seat records unspent stack, street bet, hand contribution, folded flag and last level acted at. Keep the outstanding price and last full increment. A check requires nothing due. A call pays the difference, limited by stack. A raise is a street total. Minimum opening bet = big blind. Minimum raise = price + last full increment, except for an all-in. A short all-in changes the price but does not reopen betting until cumulative increases faced equal a full raise. No raising against only all-in opponents.
4. Move clockwise past folded or all-in seats. Give the unraised big blind its option. End the street when all live stacks have acted and matched or no contested action remains. Advance through flop, turn and river with action left of the button, resetting street bets. If everyone else folds, pay immediately. If betting is exhausted, finish the physical board and select winners.
5. Return unmatched excess. Build pots by ascending contribution layers, counting folded money and excluding folded winners. Merge layers with identical contenders. Award each separately, allow ties, distribute remainders clockwise left of dealer. The sum of stacks and committed chips is invariant across play. Save the hand result, allow rebuys, then rotate.
6. Commit moves on the device. Save balances, hand history and up to 25 undo steps locally. Recenter the active player and keep their clockwise neighbors visible. Numbers represent exact chip totals while the illustrated stacks stay compact.

Rules checked against [PokerStars Hold’em](https://www.pokerstars.com/poker/games/texas-holdem/) and [Poker TDA rules 21, 23, 34, 43 and 49](https://www.pokertda.com/view-poker-tda-rules/). The moving button is a home-game choice in place of a tournament dead button.

## Optional table rules

These are the conventions used in this app. Agree on the preset before dealing. Quick play uses the no-limit rules above.

| Mode | Private cards | Deck | Showdown and betting |
| --- | --- | --- | --- |
| No-limit Hold’em | 2 | 52 | Best five of seven. The maximum is the player's stack. |
| Pot-limit Omaha high | 4 | 52 | Use exactly two private and three community cards. The largest payment equals the call plus the pot after the call, capped at the stack. Before the flop, count both blinds at their full value for sizing, including a short all-in blind ([Poker TDA, rule 56B](https://www.pokertda.com/view-poker-tda-rules/)). With 5/10 blinds, the opening maximum is 35 even if the big blind only posted 3. Award only chips actually paid. See [PokerStars on Omaha](https://www.pokerstars.com/poker/learn/lesson/plo-rules/). |
| Short deck | 2 | 36 | Six through ace. A-6-7-8-9 is the lowest straight. A flush outranks a full house and a straight outranks trips. See [six-plus hand rankings](https://www.pokerstars.com/poker/learn/strategies/rules-and-hand-rankings-in-6-holdem/). This preset keeps the two moving blinds and no-limit betting. |
| Fixed-limit Hold’em | 2 | 52 | One big blind per increase before and on the flop, two on the turn and river. The cap is four units per street including any live big blind, also heads up. Short all-ins are allowed. Each subsequent increase pays a full unit up to the cap. Reopening requires a cumulative full unit. |
| Chip counter | None required | Any | Choose a seat and put in whole chips in any order. Return all contributions or select one or more recipients. All selected seats share equally with odd chips starting left of D. There are no automatic turns, side pots or blinds. |

Card entry uses one deck. Five board cards plus the live hands must fit. For a single board this permits up to 23 two-card hands, 11 Omaha hands or 15 short-deck hands. The physical dealer must also account for folded cards and burns. Manual scoring remains available at any table size.

- **Each seat ante** takes one tenth of the big blind rounded down with a minimum of one, capped by stack, before blinds. It affects pot eligibility and does not count toward a call.
- **Big blind ante** posts the live big blind first. Up to one more big blind goes into the main pot as dead chips. It is excluded from matching, side-pot thresholds and uncalled returns. These priorities also apply heads up.
- **Straddle** is available in no-limit Hold’em and short deck with three or more seats. The seat after the big blind posts twice that blind if covered. This becomes the price and minimum increment. Action starts after the straddle.
- **Run twice** is available when betting ends at showdown before the river. With everyone's agreement, deal two independent completions sharing any exposed community cards. Each pot splits separately with any extra chip on board one. Winner constraints for side pots start fresh on each board.
- **Muck** removes that hand from every pot on both boards. Committed chips remain in place and each pot must retain a claimant. Changing boards or mucking clears draft cards and manual picks. Undo before payout to restore the prior state.
- **Schedules** double both blinds on a new deal only. A timed level advances once even after several missed deadlines. A hand-based level counts actual deals, skipping void redeals and paused deals. A scheduled break offers five minutes or an immediate deal. Neither a break nor a timer moves chips by itself. The top-up limit counts every addition after the initial stack.
