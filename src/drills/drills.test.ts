import { describe, expect, it } from 'vitest';
import { drillById, misheard, PRACTICE, SUBSTITUTE, TEST_DRILLS } from './drills';

const get = (id: string) => {
  const drill = drillById(id);
  if (!drill) throw new Error(`missing drill ${id}`);
  return drill;
};

describe('misheard', () => {
  it('spells the word the way the mistake makes it sound', () => {
    expect(misheard(get('well'), 'wAsV')).toBe('vell');
    expect(misheard(get('very'), 'vAsW')).toBe('wery');
    expect(misheard(get('think'), 'thAsS')).toBe('sink');
    expect(misheard(get('three'), 'thAsF')).toBe('free');
  });

  it('keeps the word when the lips only moved too little', () => {
    expect(misheard(get('well'), 'notEnough')).toBe('well');
  });
});

describe('drills', () => {
  it('tests each sound exactly once, starting with the classic "vell"', () => {
    expect(TEST_DRILLS.map((d) => d.sound)).toEqual(['W', 'TH', 'V']);
    expect(TEST_DRILLS[0]?.word).toBe('well');
  });

  it('pairs every sound with the lip shape it needs and the shapes that betray a substitute', () => {
    expect(get('west').target).toBe('round');
    expect(get('west').errors).toEqual({ lipTeeth: 'wAsV' });
    expect(get('voice').target).toBe('lipTeeth');
    expect(get('thumb').target).toBe('dental');
    expect(get('thumb').soundLetters).toBe(2);
  });

  it('has five practice words per sound and no unknown ids', () => {
    expect(Object.values(PRACTICE).every((list) => list.length === 5)).toBe(true);
    expect(drillById('nope')).toBeUndefined();
  });

  it('names a substitute letter for every real mistake', () => {
    expect(SUBSTITUTE).toEqual({ wAsV: 'v', vAsW: 'w', thAsS: 's', thAsF: 'f' });
  });
});
