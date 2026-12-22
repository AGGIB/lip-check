import { describe, expect, it } from 'vitest';
import { practiceOutcome } from './practiceOutcome';

describe('practiceOutcome', () => {
  it('greets the first round without comparing', () => {
    expect(practiceOutcome(null, 50)).toEqual({ title: 'done.title.first', body: 'done.body.same' });
  });

  it('tells better, same and worse apart', () => {
    expect(practiceOutcome(24, 60)).toEqual({ title: 'done.title.up', body: 'done.body.up' });
    expect(practiceOutcome(50, 53).title).toBe('done.title.same');
    expect(practiceOutcome(90, 30)).toEqual({ title: 'done.title.down', body: 'done.body.same' });
  });

  it('sends a clean sound on to the next one', () => {
    expect(practiceOutcome(60, 95)).toEqual({ title: 'done.title.up', body: 'done.body.clean' });
  });
});
