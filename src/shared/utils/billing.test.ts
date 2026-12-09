import { describe, expect, it } from 'vitest'
import { calculateBill, type Tariff } from './billing'

// The official tariff from the project brief (Section 4), used only as test data.
const tariff: Tariff = { slabs: [{ upTo: 100, rate: 3.5 }, { upTo: 200, rate: 4.8 }, { upTo: null, rate: 6 }], fixedCharge: 50, taxRate: 0.05, lateFee: 25 }

describe('calculateBill', () => {
  it('matches the worked example: 256 units', () => {
    const bill = calculateBill(256, tariff)
    expect(bill.energyCharge).toBe(1166)
    expect(bill.fixedCharge).toBe(50)
    expect(bill.tax).toBe(60.8)
    expect(bill.total).toBe(1276.8)
  })

  it('adds the flat late fee when the bill is overdue', () => {
    expect(calculateBill(256, tariff, true).total).toBe(1301.8)
    expect(calculateBill(256, tariff, true).lateFee).toBe(25)
  })

  it('0 units: only the fixed charge and its tax', () => {
    const bill = calculateBill(0, tariff)
    expect(bill.energyCharge).toBe(0)
    expect(bill.total).toBe(52.5)
  })

  it('100 units: the whole first slab', () => {
    expect(calculateBill(100, tariff).energyCharge).toBe(350)
    expect(calculateBill(100, tariff).total).toBe(420)
  })

  it('101 units: one unit enters the second slab', () => {
    expect(calculateBill(101, tariff).energyCharge).toBe(354.8)
    expect(calculateBill(101, tariff).total).toBe(425.04)
  })

  it('200 units: the whole second slab', () => {
    expect(calculateBill(200, tariff).energyCharge).toBe(830)
    expect(calculateBill(200, tariff).total).toBe(924)
  })

  it('201 units: one unit enters the third slab', () => {
    expect(calculateBill(201, tariff).energyCharge).toBe(836)
    expect(calculateBill(201, tariff).total).toBe(930.3)
  })

  it('handles part units', () => {
    expect(calculateBill(100.5, tariff).energyCharge).toBe(352.4)
  })

  it('treats negative or invalid units as 0', () => {
    expect(calculateBill(-5, tariff).total).toBe(52.5)
    expect(calculateBill(Number.NaN, tariff).total).toBe(52.5)
  })
})