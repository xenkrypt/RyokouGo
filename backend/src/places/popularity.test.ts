import { describe, expect, it } from 'vitest';
import { getPopularity } from './popularity.js';

// All tag sets below are test fixtures, not real OSM data.
describe('getPopularity', () => {
  it('starts at 1', () => {
    expect(getPopularity({})).toBe(1);
  });

  it('adds one for a wikidata tag', () => {
    expect(getPopularity({ wikidata: 'Q1' })).toBe(2);
  });

  it('adds one for a wikipedia tag', () => {
    expect(getPopularity({ wikipedia: 'en:Test' })).toBe(2);
  });

  it('adds one for a world heritage tag', () => {
    expect(getPopularity({ heritage: '1' })).toBe(2);
    expect(getPopularity({ 'heritage:operator': 'whc' })).toBe(2);
    expect(getPopularity({ 'whc:inscription_date': '1994' })).toBe(2);
  });

  it('ignores national and local heritage listings', () => {
    expect(getPopularity({ heritage: '2' })).toBe(1);
    expect(getPopularity({ heritage: '4' })).toBe(1);
    expect(getPopularity({ heritage: 'yes' })).toBe(1);
    expect(getPopularity({ 'heritage:operator': 'some society' })).toBe(1);
  });

  it('adds one for tourism=attraction and tourism=museum', () => {
    expect(getPopularity({ tourism: 'attraction' })).toBe(2);
    expect(getPopularity({ tourism: 'museum' })).toBe(2);
    expect(getPopularity({ tourism: 'viewpoint' })).toBe(1);
  });

  it('reaches 5 with every signal', () => {
    const tags = {
      wikidata: 'Q1',
      wikipedia: 'en:Test',
      heritage: '1',
      tourism: 'attraction',
    };
    expect(getPopularity(tags)).toBe(5);
  });
});
