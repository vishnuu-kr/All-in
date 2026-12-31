# All In · game plan

A companion for no-limit Texas Hold’em with physical cards and integer play chips. Players deal physical cards and can choose winners manually or enter the board and live hands for automatic evaluation at showdown.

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