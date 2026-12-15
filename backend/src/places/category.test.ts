import { describe, expect, it } from 'vitest';
import { getCategory } from './category.js';

// All tag sets below are test fixtures, not real OSM data.
describe('getCategory', () => {
  it('maps Buddhist and Shinto places of worship to temple_shrine', () => {
    expect(
      getCategory({ amenity: 'place_of_worship', religion: 'buddhist' }),
    ).toBe('temple_shrine');
    expect(
      getCategory({ amenity: 'place_of_worship', religion: 'shinto' }),
    ).toBe('temple_shrine');
  });

  it('maps building=temple and building=shrine to temple_shrine', () => {
    expect(getCategory({ building: 'temple' })).toBe('temple_shrine');
    expect(getCategory({ building: 'shrine' })).toBe('temple_shrine');
  });

  it('ignores places of worship of other religions', () => {
    expect(
      getCategory({ amenity: 'place_of_worship', religion: 'christian' }),
    ).toBeNull();
  });

  it('maps museums and galleries', () => {
    expect(getCategory({ tourism: 'museum' })).toBe('museum');
    expect(getCategory({ tourism: 'gallery' })).toBe('museum');
  });

  it('maps parks and gardens', () => {
    expect(getCategory({ leisure: 'park' })).toBe('park');
    expect(getCategory({ leisure: 'garden' })).toBe('park');
  });

  it('keeps a restaurant only when it has a wikidata or wikipedia tag', () => {
    expect(getCategory({ amenity: 'restaurant' })).toBeNull();
    expect(getCategory({ amenity: 'cafe' })).toBeNull();
    expect(getCategory({ amenity: 'restaurant', wikidata: 'Q1' })).toBe('food');
    expect(getCategory({ amenity: 'cafe', wikipedia: 'ja:Test' })).toBe('food');
  });

  it('maps malls, department stores and marketplaces to shopping', () => {
    expect(getCategory({ shop: 'mall' })).toBe('shopping');
    expect(getCategory({ shop: 'department_store' })).toBe('shopping');
    expect(getCategory({ amenity: 'marketplace' })).toBe('shopping');
  });

  it('maps attractions, viewpoints, castles and monuments to landmark', () => {
    expect(getCategory({ tourism: 'attraction' })).toBe('landmark');
    expect(getCategory({ tourism: 'viewpoint' })).toBe('landmark');
    expect(getCategory({ historic: 'castle' })).toBe('landmark');
    expect(getCategory({ historic: 'monument' })).toBe('landmark');
  });

  it('returns null for tags it does not know', () => {
    expect(getCategory({ shop: 'convenience' })).toBeNull();
    expect(getCategory({})).toBeNull();
  });

  it('uses the first matching category when several match', () => {
    expect(getCategory({ building: 'temple', tourism: 'attraction' })).toBe(
      'temple_shrine',
    );
  });
});
