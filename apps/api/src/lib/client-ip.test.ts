import { describe, expect, it } from 'vitest';
import { rateLimitIdentity } from './client-ip.js';

describe('rateLimitIdentity', () => {
  it('keeps IPv4 and unknown as they are', () => {
    expect(rateLimitIdentity('203.0.113.10')).toBe('203.0.113.10');
    expect(rateLimitIdentity('unknown')).toBe('unknown');
  });

  it('collapses every address in one IPv6 /64 to the same identity, in any spelling', () => {
    const a = rateLimitIdentity('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
    expect(a).toBe('2001:db8:1:2::/64');
    expect(rateLimitIdentity('2001:0DB8:0001:0002::1')).toBe(a);
    expect(rateLimitIdentity('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe(a);
    expect(rateLimitIdentity('2001:db8:1:3::1')).not.toBe(a);
  });

  it('maps IPv4-mapped IPv6 back to the IPv4 address', () => {
    expect(rateLimitIdentity('::ffff:203.0.113.10')).toBe('203.0.113.10');
    expect(rateLimitIdentity('::ffff:cb00:710a')).toBe('203.0.113.10');
  });

  it('handles compressed, loopback and zone-id forms', () => {
    expect(rateLimitIdentity('::1')).toBe('0:0:0:0::/64');
    expect(rateLimitIdentity('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
  });
});
