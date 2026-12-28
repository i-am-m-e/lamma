# Helping someone back into their account

For someone who has lost **both** their password and their recovery method (the recovery code, or the
authenticator app). If they still have one of them, they don't need you: "Forgot your password?" in
Lamma is enough.

## First, be sure who is asking

Whoever gets the code can take over the account. Before you run anything:

- Talk to them in person, on a call, or in a chat you **already** had with them.
- Don't act on a message from a new number, a new address, or someone asking on their behalf.
- Ask for their exact username. If something feels off, wait.

## Give them a code

On the Mac, in Terminal:

```bash
cd ~/Projects/lamma && npm run reset-code -- their_username
```

1. It shows the account, when it was made and how it resets now. Nothing has changed yet.
2. Type the username again to go ahead, or press Return to stop.
3. It shows a one-time code, once. Send it to them privately, then clear the window (Command-K).

They open <https://i-am-m-e.github.io/lamma/#/account/forgot> ("Forgot your password?"), and type their
username, the code and a new password. Lamma then shows them a new recovery code of their own to keep,
and signs out their other phones. You never see their password or that new code.

## Good to know

- If they used an authenticator app, the code replaces it. The old entry in the app stops working and
  can be deleted.
- Their progress is safe. Their old password keeps working until they use the code.
- **The code got lost, or went to the wrong person, and hasn't been used:** run the command again. The
  first code stops working at once.
- **The wrong person already used it:** run it again and get the new code to the right person. Using it
  signs everyone else out.
- **"Sign in to Cloudflare first":** run `npx wrangler@4 login`, sign in, and try again.
- **They're told to wait:** the command clears the wait on their username. If their internet address
  has also had too many wrong tries, it clears within an hour.
- To try it out safely, add `--local`: it then uses the test copy that `wrangler dev` keeps on this Mac.

Only a scrambled form of the code is stored. The command works through your own Cloudflare sign-in; the
app and the server have no way to run it.
