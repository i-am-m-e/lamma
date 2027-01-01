# Chats with choices

Until now a chat had one right reply at each turn, so it always went the same way. From Unit 13 on, some turns have two right
replies, and what comes next follows from the one picked. A chat can also end with one short culture tip.

**Considered:** a separate "scene" screen with its own format (more to build, record and test, and a second kind of chat to
learn), or whole alternative endings (twice the recording for little change). Marking single lines in the chats we have is the
smallest change that gives real choices, and recording, publishing and checking mode keep working as they are.

In a unit's YAML, lines stay one flat list:

- `or: [l03]` on a learner line: `l03`, right after it, is another right reply at the same turn. That turn has one `wrong`
  reply, so there are still three to choose from.
- `after: l03` on any later line: it is only said if `l03` was picked.
- `tip` on the chat: shown once the chat is over, before the questions.

Every way through a chat has 10 to 16 lines, and the questions at the end are true whichever way it went. At a turn with two
right replies the panel says so. Playing the chat again and picking differently gives the other lines.

People outside the family (a waiter, a shop assistant) are in `cast.yaml` with `stranger: true`. They speak in chats, but
practice never asks what to say to them.
