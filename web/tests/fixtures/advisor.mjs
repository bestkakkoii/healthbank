// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Synthetic identifiers only. No patient data, credentials or model connections.
export const canaries = ['合成姓名甲', '1970-02-03', 'A123456789', '123456789012', '0912345678', '02-23456789',
  '台北市合成路99號', 'synthetic@example.invalid', 'ACCOUNT-SYNTHETIC-0001', '合成醫師乙', 'RECORD-SYNTHETIC-0002',
  'CLAIM-SYNTHETIC-0003', '備註合成隱私不能外傳', '假想綜合醫院', '合成測試診所'];
export const scalar = value => ({ low: { value: String(value), inclusive: true }, high: { value: String(value), inclusive: true } });
export const filter = (overrides = {}) => ({ category: 'lab', concept: 'LDL', date_role: 'collection', from_day: null,
  to_day: null, institution: null, drug_class: null, predicate: null, ...overrides });
export const policy = () => ({ mode: 'mock-only', adultConsent: true, adultAge: 30, zdrOnly: true,
  allowSafetyRetentionGoogle: false, allowSafetyRetentionOther: false, contentLogging: false, training: false,
  upstreams: [{ id: 'Synthetic ZDR', retention: 'zdr' }] });
export const dataset = () => ({ version: { dataset: 'LOCAL-DATASET-VERSION-1', cache: 'LOCAL-CACHE-VERSION-1', epoch: 1 },
  catalog: [{ id: 'LDL', label: 'LDL', category: 'lab' }, { id: 'HDL', label: 'HDL', category: 'lab' },
    { id: 'statin', label: 'Atorvastatin', category: 'prescription' }, { id: 'visit', label: '就醫', category: 'visit' }],
  coverage: { lab: 'complete', prescription: 'partial', visit: 'partial' },
  records: [
    ...[160, 140, 120, 100].map((value, index) => ({ id: `LOCAL-LAB-OCCURRENCE-${index}`, category: 'lab', concept: 'LDL',
      institution: index === 3 ? canaries[14] : canaries[13], date: ['2024-01-01', '2024-01-03', '2024-01-03', '2024-01-05'][index],
      dateRole: 'collection', unit: 'mg/dL', value: scalar(value), reference: { low: null, high: { value: index === 3 ? '90' : '130', inclusive: true }, unit: 'mg/dL' },
      privateFields: { name: canaries[0], birth_date: canaries[1], national_id: canaries[2], nhi_card_number: canaries[3], phone: canaries[4],
        address: canaries[6], email: canaries[7], account_id: canaries[8], doctor_name: canaries[9], record_number: canaries[10], claim_number: canaries[11], notes: canaries[12] } })),
    { id: 'LOCAL-EVENT-OCCURRENCE-1', category: 'prescription', concept: 'statin', institution: canaries[13], date: '2024-01-03',
      dateRole: 'prescribed', unit: null, value: null, reference: null, drugClass: 'C10AA01', dose: { value: '10', unit: 'mg' }, frequency: 'daily', daysSupplied: 28 },
  ],
});
export const native = (id, name, args) => ({ id, name, arguments: JSON.stringify(args) });
export const turn = (...tool_calls) => ({ tool_calls });
export const finish = (id, results, status = 'ok', layout = 'summary') => turn(native(id, 'finish', { result_ids: results, layout_enum: layout, status }));
export function mock(script) {
  let index = 0;
  return { kind: 'scripted-mock', async next(payload, signal) {
    signal.throwIfAborted();
    const step = script[index++];
    if (typeof step === 'function') return step(payload, signal);
    return step;
  } };
}
export const question = (overrides = {}) => ({ dataset: dataset(), anchorDate: '2024-01-05', question: '我的LDL平均', scenario: 'comparisons',
  policy: policy(), signal: new AbortController().signal, isCurrent: () => true, ...overrides });
