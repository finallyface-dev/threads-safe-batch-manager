# Threads Toolkit — Follower Manager, Copy Text & Clean Links

Useful tools for Threads: preview and select accounts to remove followers or unfollow in batches, copy post text, and copy clean links. Includes confirmation, pause, stop, and waiting-time estimates.

If you find this script useful, please give it a star on [GitHub](https://github.com/finallyface-dev/threads-safe-batch-manager).

## 1.3.13 changes

The final confirmation shows up to the first three selected accounts in processing order, the interval between accounts, and the total expected wait. If you select four accounts with a 10-second interval, the preview and confirmation both show 30 seconds of waiting. Page loads and confirmations take extra time.

If your selection or interval changes during confirmation, the toolkit keeps your latest choices and asks you to review them again. It checks each account even when the count stays the same. If the batch limit changes or a preview checkbox is replaced, you need to scan again.

## 1.3.12 changes

The toolkit checks the visible **Followers** and **Following** tabs in the current list during scanning and confirmation. If tabs are duplicated, both are selected, or their labels conflict, it stops and asks you to scan again. The scan ignores accounts and buttons from other dialogs.

The large-batch warning now follows your selection. It appears when you select more than 25 accounts and clears when you reduce the selection to 25 or fewer.

## 1.3.11 changes

When a post contains a collapsible details section, **Copy post text** copies only its visible summary while the section is closed. Expand it and copy again to include the body. If the link that identifies the post is inside the section, both copy buttons update as you open or close it.

## 1.3.10 changes

When the page folds a paragraph using `content-visibility: hidden`, **Copy post text** skips the folded text. Expand the paragraph and copy again to include it.

Both copy buttons appear when the post is visible and its visible links identify a single post. If the post or its link was hidden, the buttons return when that condition is met again.

## 1.3.9 changes

When a post preserves spacing in a list, code sample, or poem, **Copy post text** now keeps its indentation, tabs, repeated spaces, and blank lines. Ordinary paragraphs in the same post still collapse spaces as they do on screen.

## 1.3.8 changes

After an account is processed, the batch pauses if you switch accounts, the toolkit can no longer identify the signed-in account, or you leave the profile during the countdown. You stay on the page you chose, even if the change happens just as the countdown ends.

The toolkit keeps the completed count and the original waiting period. Once the original account is active and you confirm you want to continue, the batch resumes with the next item.

## 1.3.7 changes

Some links to the same post differ only by a trailing slash. The toolkit now recognizes them as one post and shows both copy buttons. The copied link preserves the case of the post ID and removes the trailing slash, query parameters, and fragment.

Relative links on profile pages, such as `post/ABC`, are checked against their actual destination. The copy tools appear only when the links identify a single Threads post.

## 1.3.6 changes

Batch countdowns now check pause and stop requests and Threads restrictions at the end of the final wait. A pause request arriving on that final tick pauses the batch before it continues.

When a wait finishes or an error arrives, the script checks which batch it belongs to. After you start a new batch, delayed errors from the previous batch are ignored so the new queue, progress, and status are preserved.

## 1.3.5 changes

The scan now keeps track of the followers or following list it opened. If Threads replaces that window, the script discards the preview and asks you to scan again. Accounts that load as you scroll in the original window can still be added to the preview.

When you click Start and again after the final confirmation, the script checks the signed-in account, profile, list window, and selected tab before creating a batch from your selection.

## 1.3.4 changes

Profile loading now checks stop and pause requests, account and target-page changes, and platform restrictions. It can wait for the navigation identity to load, but cannot change relationships before verifying that identity.

Post tools recheck permalinks that gain text or icons, including changes to existing text nodes. Hidden or transparent posts and link containers are excluded, and visibility is checked again when copying.

This release adds offline profile-loading, dynamic-link, and visibility regressions, plus version and batch-setting checks across all four bilingual descriptions. No follower removal or unfollowing was tested on a real account. The 50-account cap, default of 10, 8–30 second delay, confirmations, pause, skip, and stop controls are unchanged.

## 1.3.3 changes

Batch waits recheck account identity, the target page, and platform restrictions before accepting a result. Stop and safety-pause signals end the wait instead of being retried as loading errors. Unknown action results are still not retried.

Post tools now recheck existing links and visibility changes without repeatedly refreshing for their own toolbar updates. This release adds offline regression and release-integrity checks; it was not tested by removing followers or unfollowing on a real account.

## Features

- Optional tools to copy identifiable visible post text and clean post links. Enable them in the panel; they are off by default. Supports identifiable articles and current Threads pressable post containers. Collapsed text may be omitted, and ambiguous post links prevent copying.

- Separate modes for removing followers and unfollowing accounts.
- A read-only preview of every account collected for the batch.
- Individual checkboxes, Select all, and Deselect all. Only selected accounts are processed.
- Up to 50 accounts per batch, with a default of 10. Batches above 25 show an additional warning.
- An adjustable delay of 8–30 seconds and an estimate of waiting time. Page loading and confirmation take additional time.
- Typed batch confirmation and a final confirmation dialog.
- Pause after the current account, explicitly skip a paused item, or stop and clear the batch.
- Stop scanning while a list opens, tabs switch, or scrolling settles. The panel scrolls on short screens, and waiting-time estimates update as you edit the delay.
- Automatic pause when account identity changes, controls are unclear, or Threads displays verification, errors, or action limits.

## How to use

1. Install the userscript with a userscript manager and sign in to Threads.
2. Open your own profile and close any existing followers or following dialog.
3. Choose Remove followers or Unfollow, then set the batch size and delay.
4. Click Scan and preview. Review the accounts and deselect any you want to keep.
5. Click Confirm and start, enter the requested confirmation phrase, and accept the final confirmation.
6. Keep the tab open while the script visits each selected profile. Use the pause or stop controls when needed.

The current panel labels and confirmation phrases are in Traditional Chinese. The script recognizes supported Threads controls in Traditional Chinese, Simplified Chinese, and English.

Removing a follower does not unfollow that account. Unfollowing an account does not remove them as your follower, block them, or report them.

## Privacy and limitations

The script uses visible Threads page controls. It does not use private APIs, collect login credentials, send account lists to the author, load external code, or include ads or telemetry.

Batch data is stored in the current tab's `sessionStorage`. Threads page code on the same origin can access this storage. The target queue is removed after completion. A summary remains until you clear it or close the tab.

The script is not affiliated with or authorized by Meta. Automated scanning and relationship changes may lead to verification prompts or account restrictions. The batch cap and delay do not guarantee account safety.

Threads interface changes may cause the script to pause. An unknown action result is not automatically retried. Reloading the page or navigating through browser history pauses the batch. Relationship changes already sent to Threads cannot be undone by this script.

## License and source

MIT License. Source code and issue reports are available on [GitHub](https://github.com/finallyface-dev/threads-safe-batch-manager).
