import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'
import { z } from 'zod'

export function normalizeIpAddress(value?: string | null): string | null {
  const address = value?.trim()
  if (!address || !isIP(address) || address.includes('%')) return null
  return ipaddr.process(address).toString()
}

function addressNumber(address: string): bigint {
  return ipaddr.parse(address).toByteArray().reduce((value, byte) => (value << 8n) + BigInt(byte), 0n)
}

function parseIpRule(rule: string): { family: number; start: bigint; end: bigint } | null {
  const range = rule.trim().split(/\s*-\s*/)
  if (range.length === 2) {
    const start = normalizeIpAddress(range[0])
    const end = normalizeIpAddress(range[1])
    if (!start || !end || isIP(start) !== isIP(end) || addressNumber(start) > addressNumber(end)) return null
    return { family: isIP(start), start: addressNumber(start), end: addressNumber(end) }
  }
  if (range.length !== 1) return null
  const parts = rule.trim().split('/')
  const address = normalizeIpAddress(parts[0])
  if (!address || parts.length > 2) return null
  const family = isIP(address)
  const bits = family === 4 ? 32 : 128
  let prefix = bits
  if (parts.length === 2) {
    if (!/^\d{1,3}$/.test(parts[1]!)) return null
    prefix = Number(parts[1])
    // IPv4-mapped IPv6 CIDRs use IPv6 prefix lengths (e.g. /120 => IPv4 /24).
    if (isIP(parts[0]!) === 6 && family === 4) {
      if (prefix < 96 || prefix > 128) return null
      prefix -= 96
    }
    if (prefix < 0 || prefix > bits) return null
  }
  const hostBits = BigInt(bits - prefix)
  const start = (addressNumber(address) >> hostBits) << hostBits
  return { family, start, end: start + (1n << hostBits) - 1n }
}

export function isValidIpRule(rule: string): boolean {
  return parseIpRule(rule) !== null
}

export function matchesAllowedIp(address: string, rules: readonly string[]): boolean {
  const normalized = normalizeIpAddress(address)
  if (!normalized) return false
  const value = addressNumber(normalized)
  return rules.flatMap(rule => rule.split(',')).some(rule => {
    const parsed = parseIpRule(rule)
    return parsed !== null && parsed.family === isIP(normalized) && value >= parsed.start && value <= parsed.end
  })
}

export function isLoopbackIp(address: string): boolean {
  return matchesAllowedIp(address, ['127.0.0.0/8', '::1'])
}

export const allowedIpRangesSchema = z.array(z.string().trim().max(5000)).max(50).default([])
  .transform(entries => entries.flatMap(entry => entry.split(',').map(rule => rule.trim())))
  .pipe(z.array(z.string().min(1).max(100).refine(isValidIpRule, {
    message: 'IP không hợp lệ. Hãy nhập IP, CIDR hoặc khoảng IP cùng phiên bản.',
  })).max(50))
