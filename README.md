# All In

[Open All In](https://vishnuu-kr.github.io/All-in/)

An offline, installable chip tracker for home poker. Pass a single device between players while dealing physical cards.

## Game modes and table tools

Open **New game → Game rules** for pot-limit Omaha, short deck, fixed-limit Hold’em or a manual chip counter. Quick play starts no-limit Hold’em. The same panel lets you draw seats, choose antes, enable a straddle where allowed, limit top-ups or schedule blind levels and breaks. Save a lineup to reuse its rules. Read the [house rules](RULES.md) before dealing a variant.

- Open **Table menu → Table tools** for a dealer checklist, optional 15, 30 or 60 second shot clock, session summary and denomination suggestions. A shot clock is a reminder. It cannot fold a hand. Tap it to restart. Opening a menu resets it.
- **Two sides** turns the phone display for the second half of the seats after the chips settle. Flip the view manually to swap ends. **Public board** is a read-only view on this same device. It shows anonymous seat numbers, stacks, contributions and table status. Close it before betting. Anyone with the phone can close it.
- At an early showdown use **Choose winners → Run twice or muck** before entering cards. Select winners for each board manually or enter cards once. In card entry, the remaining cards on board two come after the private cards. The app keeps any common flop and turn.
- **Settings** includes left-handed actions, larger amounts, grouped number formats and optional Spanish betting controls. Menus and the guide are in English. Enter whole chips with plain digits.
- **Games & backups** counts archived sessions by mode on this device. A restored copy can add a second archive. No usage data leaves the device.

## Play immediately

Use **New game** on the home screen to choose your players or **Quick play** to try a six-player table. Resume returns to the saved table. Use the All In logo to go home. Standings tracks the active session and History lets you filter by hand and export the log. Starting a new game archives the current session on this device.

For a standalone copy, build the project and open **All-In.html** in a browser that supports local HTML files. It includes the code, fonts, cards, avatars and sounds. No installation or connection is needed. The playable example starts with six people. Tap **New game** to replace it with your own table.

1. Type a starting stack or pick a preset. The blinds and five chips update automatically. Edit either blind or choose **Edit chips** to customize the values. **Custom · Reset** restores suggestions and **Last stakes** recalls the previous table. Seat players clockwise. Tap a face to change the avatar and D to set the first dealer. Individual stack overrides stay in place when the shared stack changes.
2. Buttons show how much leaves your stack now. For example, if you have 195 in this round and face a bet of 300, **Call 105** pays 105. **Raise · pay 210** pays 210, including the 105 call and a 105 raise, bringing your round total to 405. Tap Raise or Bet to preview the minimum. The first chip replaces the suggestion. Each additional chip adds its value. Hold a chip to repeat.
3. Push one chip straight up (left in phone landscape) or drag it to the pot. Release when the ring lights to pay the previewed amount. Pull back to the rack before release to cancel. Below the minimum, the chip returns to the rack and its value stays in your draft and the editor shows how much more you need. Clear cancels the draft.
4. Hold Fold, Call, Check, Raise or Bet until the progress fills, then release. Slide away or let go early to cancel. You can hold Space or Enter on a focused action. The next player moves into place after the chips land.
5. **All in is immediate by default.** Tap All in or swipe the bar below the chips toward the pot. Release once the ring lights up. Pull back before release to cancel the swipe. With **Protect all in** enabled, hold the resulting bet to commit it. When the only call uses the entire stack, hold **Call all-in**. Undo reverses the last completed action.
6. Deal the physical board as the street changes. Three cards flip on the flop, then one each on the turn and river. If betting ends early at showdown, the remaining cards flip together in sequence. Gold symbols mark dealt cards. At showdown, tap **Choose winners** to select players manually or **Enter cards to find the winner** to compare hands. Enter five community cards and two cards per live player. Review the strongest five cards for each pot, then tap **Award chips**. The card picker uses one 52-card deck and supports up to 23 live hands. Entries save locally with the current hand. Undo after payout restores the cards for corrections. A fold that leaves a single player automatically awards the pot. Add chips under Players between hands.
7. Tap the pot to review actions during a hand. Use the speaker control to mute or enable sound effects. The device’s reduced-motion setting skips animation.

The table follows the active player. Phones focus on the acting player. Tap the players icon for everyone or enable **Show other seats** in the table menu or Settings. In full table mode up to six seats appear at once, with priority given to players still in the hand. The player panel shows the stack and the amount to call. When sizing a raise it shows the immediate payment. The tray previews the call, raise increment, resulting round total when applicable, and remaining stack. When raising is closed, Fold and Call expand to fill the action row. Use Players for the full roster. There is no coded seat cap. Memory, storage and the physical deck still impose practical constraints. The pot keeps its growing pile through the hand. The visible pile is capped at 55 illustrative chips to keep the animation smooth. Numeric totals are exact. At payout, the chips sweep toward the winner or divide between winners.

Game history, the betting round, the pile, balances and up to 25 undo steps are saved in IndexedDB. Existing localTable games migrate on first use. A single tab holds the game on browsers that support Web Locks. The storage revision also prevents a stale save from replacing a newer one. Clearing site data, changing browsers or moving the standalone file can lose access to that save. Keep the file at the same path. The standalone file and installed PWA each have their own save.

Each player's rack scales with their balance. A full starting stack shows 32 chips, half shows 16, and a double-up shows 44. The display keeps one chip per betting shortcut while you have chips left and tops out at 52 for large stacks. The number beside your name is your exact balance. An all-in moves every visible chip to the pot. A single winner's rack refills as the payout lands.

## Host tools

- Open **Games & backups** in History, Settings or the table menu. Save a private JSON backup before changing devices. Importing a verified copy archives any active game. Use the card-free History text export when sharing a recap with friends.
- Backups contain player names and entered cards. Archive deletion is permanent. To clear local games, end the current game and remove its archives. Named lineups can be deleted in New game. No account or payment service is involved.
- **Players → Manage seats & next deal** lets you queue arrivals, sit-outs, returns, top-ups and exits. Apply or cancel queued requests after payout. **Correct a hand** previews undo, supports redo and returns bets on a misdeal.
- The optional **Blind clock** doubles blinds at the next new hand. Pause it for breaks or queue a level manually. It advances one level at a time even after a long interruption.
- **History → Replay & bookmarks** shows the balances captured with new events. Earlier imported logs may have text only.
- **Settings → Confirm by tap** allows untimed confirmation. Try the practice hand before play. Quiet table suppresses incidental effects. High contrast and four-color suits are optional.
- In the installed PWA, check **Settings** for Ready offline before disconnecting. Only apply an available update at a hand boundary. If a save fails, keep the tab open, save a backup and retry.

## Table preferences

- **Starting depth** targets 50, 100 (default) or 200 big blinds for a new game. The blinds round to whole-chip levels, with a minimum of 1 / 2. The setup preview shows the actual depth. **Show stack depth** also shows big blinds during play.
- **Hold duration** sets the action delay to 320, 480 or 750 milliseconds. **Haptic feedback** is available on devices with vibration support.
- Rebuys default to the player's original stack. You can change the amount before adding chips.

- Switch **Show avatars** off from New game, Settings, or the table menu. Names, positions and balances remain visible. The choice persists on this device.
- Adjust effects volume in Settings, or mute using the speaker. Enable **Quick turns** for immediate handoffs.
- Push a chip to fill the pot ring. The selected chip follows your finger. Swiping the bar lifts all five stacks. Release when armed to send chips into the pot or pull back to cancel.
- While editing, undo the last chip or choose a legal preset. Pot fractions use the pot after the call, rounded down to a whole chip. Unavailable amounts are hidden. Dragging a chip that exceeds your remaining stack previews an all-in and waits for a hold.
- For manual payouts, choose the main pot first and tap every tied winner. The app carries eligible winners into side pots and shows each share before you award the chips. Uncalled chips go back to the player who bet them.
- Standings rank remaining stacks. Gains and losses include completed hands only. Select a hand in History to review its actions in order and export just that hand.

## Installable version

The PWA in dist works offline after its first successful load on localhost or HTTPS. On iPhone, open the HTTPS version in Safari, choose Share, Add to Home Screen and Open as Web App. Open it once from the Home Screen with a connection before disconnecting. See [Apple’s guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27). iOS file previews may not run local JavaScript.

## Development

Use Node.js 22.21 or newer. Run `npm ci`, then `npm run build` to create the PWA and the standalone HTML. Run `npm start` to preview the static production build at [localhost:4173](http://localhost:4173). Use `npm run dev` for local development.

Run `node tests/club.mjs` and `node tests/runouts.mjs` against the local preview to exercise variants, a flipped drag, private card entry, recovery and two-board payouts. Add `--webkit` to either command for WebKit.

Run `npm test` for the rules. Set LONG_RUN=1 for 10,000 seeded hands. Run `node tests/session.mjs` and `node tests/session.mjs --webkit` to check the session, recovery and host tools. With the production preview running, Google Chrome and Playwright WebKit available, run `node tests/browser.mjs` to test offline play, chip actions, sound, undo, seating, showdown and rebuys. Install the WebKit test runtime with `npx playwright install webkit` if needed.

[Rules and research](RULES.md) 

The home illustration and chips are original Blender models rendered with Cycles. The images in public are ready to use. To regenerate, install bpy 5.1.2 for Python 3.13, then run `python design/chips.py` and `node design/pack.mjs`. For the launcher icons, launch artwork and home illustration, run `python design/brand.py` and `node design/brand.mjs`. The production build generates iPhone and iPad launch sizes from the shared artwork. Run `node tests/launch.mjs` against the local preview to check asset dimensions, safe areas and touch targets. The stationary stacks use pre-rendered transparent layers. During a drag, bet or payout, a Canvas 2D renderer projects the moving cylinders at changing angles. It uses the same proportions as the Blender chips. Sound follows the speed of the drag and the timing of landings. Browsers without Web Audio use local WAV playback. Instant and reduced-motion modes skip the flight.

Run `node tests/audit.mjs` and `node tests/audit.mjs --webkit` for mobile validation, oversized chip previews, side pots, refunds, standings, saved sessions, and filtered exports.

Run `node tests/auditplus.mjs` and `node tests/auditplus.mjs --webkit` for independent winner selection, chip counter resets, Omaha seat cards and single-chip landings.

Run `node tests/chip-scene.mjs` and `node tests/chip-scene.mjs --webkit` to check pickup, payouts, muted audio, and cleanup on cancellation and interruption.

Run `node tests/iphone.mjs` for WebKit iPhone screen profiles, first-paint chip checks, simulated safe areas, taps and pointer gestures. Run `node tests/iphone.mjs --touch` for continuous touch, interruptions and multi-touch cancellation in Chrome. These checks use emulation.

Run `node tests/preferences.mjs` for avatar-free play, draft controls, and quick turns. Run `node tests/lobby.mjs` for home, settings, history export, and offline navigation. The GitHub Pages site uses the root of the `gh-pages` branch. Publish the contents of `dist` and an empty `.nojekyll` there after building. Never publish a local session or an exported log.
