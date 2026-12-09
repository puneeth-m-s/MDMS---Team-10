import { downloadPdf } from './pdf'
import { resolveBillBreakdown, type Tariff } from './billing'
import type { Bill, Payment } from '../../features/end-user/types'

const rs = (amount: number) =>
  `Rs. ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}`

export function downloadPaymentReceipt(payment: Payment, billMonth: string, bill?: Bill, tariff?: Tariff) {
  const englishMonth = new Date(`${billMonth}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const paymentDate = new Date(payment.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  const dueDate = bill?.dueDate
    ? new Date(`${bill.dueDate.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'

  const sections: { heading?: string; head: string[]; body: string[][] }[] = [
    {
      heading: 'Payment Details',
      head: ['Billing Month', 'Meter ID', 'Method', 'Status', 'Date', 'Total Paid'],
      body: [[englishMonth, bill?.meterId ?? payment.meterId, payment.method, payment.status, paymentDate, rs(payment.amount)]],
    },
  ]

  if (bill) {
    const resolved = tariff ? resolveBillBreakdown(bill, tariff) : null
    const breakdownRows: string[][] = []
    if (resolved) {
      resolved.slabs.forEach((s, i) => {
        const label = s.to !== null ? `Slab ${i + 1} (${s.from}-${s.to} units @ Rs. ${s.rate.toFixed(2)})` : `Slab ${i + 1} (Above ${s.from - 1} units @ Rs. ${s.rate.toFixed(2)})`
        breakdownRows.push([label, `${s.units.toFixed(1)} kWh`, rs(s.amount)])
      })
    }
    const units = resolved?.units ?? bill.units
    const energy = resolved?.energyCharge ?? bill.energyCharge
    const fixed = resolved?.fixedCharge ?? bill.fixedCharge
    const tax = resolved?.tax ?? bill.tax
    const lateFee = resolved?.lateFee ?? bill.lateFee
    breakdownRows.push(['Energy Charge Subtotal', `${units.toFixed(1)} kWh`, rs(energy)])
    breakdownRows.push(['Fixed Charge', '—', rs(fixed)])
    breakdownRows.push(['Electricity Tax (5% of energy + fixed)', '—', rs(tax)])
    breakdownRows.push(['Late Fee', lateFee > 0 ? `Due ${dueDate}` : 'On time', rs(lateFee)])
    breakdownRows.push(['Total Paid', `${units.toFixed(1)} kWh`, rs(payment.amount)])

    sections.push({
      heading: 'Charge Breakdown',
      head: ['Component', 'Basis', 'Amount'],
      body: breakdownRows,
    })
  }

  downloadPdf({
    filename: `payment-receipt-${payment.transactionId}.pdf`,
    title: 'MDMS payment receipt',
    subtitle: `Transaction ID: ${payment.transactionId} | Due date: ${dueDate}`,
    orientation: 'portrait',
    sections,
  })
}
