import { fireEvent, screen, within } from '@testing-library/preact';
import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { DIALOGUE_XP } from '../domain/streak';
import { DialogueScreen } from './Dialogue';
import { renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';

function toQuestions() {
  fireEvent.click(screen.getByRole('button', { name: 'Questions' }));
}

function answerQuestion(right: boolean) {
  const q = c.units[0].dialogue!.questions[0];
  const options = screen.getByRole('group', { name: 'Choices' });
  const pick = right ? q.answer : (q.answer + 1) % q.options.length;
  fireEvent.click(within(options).getByRole('button', { name: q.options[pick] }));
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.getByText(right ? 'Right!' : 'Not quite')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

test('phase 1 lists every line with the speaker name for non-me lines', () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
  const chat = screen.getByRole('list', { name: 'Conversation' });
  const lines = within(chat).getAllByRole('listitem');
  expect(lines).toHaveLength(2);
  expect(within(lines[0]).getByText('Tata')).toBeTruthy();
  expect(within(lines[1]).getByText('You')).toBeTruthy();
  expect(within(lines[1]).queryByText('Tata')).toBeNull();
  expect(screen.getByRole('button', { name: 'Play all' })).toBeTruthy();
  expect(within(lines[0]).getByRole('button', { name: 'Play' })).toBeTruthy();
  expect(within(lines[0]).getByRole('button', { name: 'Play slowly' })).toBeTruthy();
});

test('your-turn offers exactly 3 options at each me line and continues after a pick', () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
  toQuestions();
  answerQuestion(true);
  expect(screen.getByRole('heading', { name: 'Your turn' })).toBeTruthy();
  // Tata's opening line is shown; the learner's line waits for her pick.
  expect(screen.getByText('نورتي!')).toBeTruthy();
  const reply = screen.getByRole('group', { name: 'Your reply' });
  const options = within(reply).getAllByRole('button');
  expect(options).toHaveLength(3);
  expect(options.map((o) => o.querySelector('[lang="ar"]')?.textContent).sort()).toEqual(['إزيكم؟', 'ده نورك', 'مع السلامة'].sort());
  fireEvent.click(within(reply).getByRole('button', { name: /^مع السلامة/ }));
  expect(screen.getByText('Not quite')).toBeTruthy();
  expect(screen.queryByRole('group', { name: 'Your reply' })).toBeNull();
  // The real line joins the conversation.
  expect(within(screen.getByRole('list', { name: 'Conversation' })).getByText("That's your light.")).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Finish' })).toBeTruthy();
});

test('finishing marks dialogue done and adds 15 XP', () => {
  const app = renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
  toQuestions();
  answerQuestion(false);
  fireEvent.click(within(screen.getByRole('group', { name: 'Your reply' })).getByRole('button', { name: /^ده نورك/ }));
  expect(screen.getByText('Right!')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  expect(app.progress().dialoguesDone).toEqual({ 'u1-dlg': TODAY });
  expect(app.progress().xpByDay[TODAY]).toBe(DIALOGUE_XP);
  expect(screen.getByRole('heading', { name: 'Conversation complete' })).toBeTruthy();
  // 1 of 2 right: the question was missed, the reply was right.
  expect(screen.getByText('50%')).toBeTruthy();
});

test('an unknown unit says so and offers the way home', () => {
  renderWithApp(<DialogueScreen unit={9} />, { content: c });
  expect(screen.getByText(/couldn't find that conversation/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /Home/ }).getAttribute('href')).toBe('#/');
});
