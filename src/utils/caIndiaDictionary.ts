export type CADictCategory =
  | 'Accounting'
  | 'Taxation'
  | 'GST'
  | 'Audit'
  | 'Corporate Law'
  | 'Costing'
  | 'Finance';

export interface CADictEntry {
  term: string;
  aliases?: string[];
  category: CADictCategory;
  meaning: string;
  reference: string;
  example?: string;
}

export const CA_INDIA_DICTIONARY: CADictEntry[] = [
  // ACCOUNTING & IND AS
  {
    term: 'Depreciation',
    aliases: ['dep', 'depreciated', 'depreciating'],
    category: 'Accounting',
    meaning: 'Systematic allocation of the depreciable amount of a tangible fixed asset (PPE) over its useful life. In India, calculated as per Schedule II (Companies Act 2013) for books and Sec. 32 (WDV block of assets) for Income Tax.',
    reference: 'AS 10 / Ind AS 16 · Companies Act Sch. II · Sec. 32 IT Act',
    example: 'Machinery cost ₹10L, residual ₹1L, life 9 yrs → SLM ₹1L/yr.',
  },
  {
    term: 'Amortization',
    aliases: ['amortisation', 'amortize', 'amortised'],
    category: 'Accounting',
    meaning: 'Systematic allocation of the depreciable amount of an intangible asset (e.g., software, patent, copyright) over its useful life.',
    reference: 'AS 26 / Ind AS 38',
    example: 'Patent costing ₹5L with 5-year useful life → ₹1L/yr amortized.',
  },
  {
    term: 'Impairment',
    aliases: ['impairment loss', 'impaired'],
    category: 'Accounting',
    meaning: 'Reduction in the carrying amount of an asset when its carrying amount exceeds its recoverable amount (higher of Fair Value less Costs to Sell and Value in Use).',
    reference: 'AS 28 / Ind AS 36',
    example: 'Carrying value ₹8L, recoverable ₹6.2L → Impairment loss ₹1.8L.',
  },
  {
    term: 'Provision',
    aliases: ['provisions'],
    category: 'Accounting',
    meaning: 'A liability of uncertain timing or amount arising from a present obligation due to a past event, where an outflow of resources is probable and reliably estimable.',
    reference: 'AS 29 / Ind AS 37',
    example: 'Provision for warranty claims or doubtful debts.',
  },
  {
    term: 'Contingent Liability',
    aliases: ['contingent'],
    category: 'Accounting',
    meaning: 'A possible obligation depending on uncertain future events, or a present obligation not recognized because outflow is not probable or not reliably measurable. Disclosed in Notes to Accounts, not on the Balance Sheet face.',
    reference: 'AS 29 / Ind AS 37',
    example: 'Pending court suit or disputed tax demand under appeal.',
  },
  {
    term: 'Reserve',
    aliases: ['reserves', 'general reserve', 'capital reserve'],
    category: 'Accounting',
    meaning: 'Appropriation of profits retained in the business to strengthen financial position or meet specific statutory/future purposes (e.g., General Reserve, Securities Premium, DRR).',
    reference: 'Companies Act 2013 Schedule III',
    example: 'Transferring 10% of net profit to General Reserve.',
  },
  {
    term: 'Capital Expenditure',
    aliases: ['capex', 'capital exp'],
    category: 'Accounting',
    meaning: 'Expenditure that creates an asset or enhances the earning capacity/useful life of an existing asset, giving benefits over more than one accounting period. Capitalized on the Balance Sheet.',
    reference: 'AS 10 / Ind AS 16',
    example: 'Purchase of plant, building construction, major engine overhaul.',
  },
  {
    term: 'Revenue Expenditure',
    aliases: ['revex', 'revenue exp'],
    category: 'Accounting',
    meaning: 'Recurring expenditure incurred in the normal course of business to maintain existing assets or earn current-period revenue. Charged directly to the Statement of P&L.',
    reference: 'Ind AS Framework · Schedule III',
    example: 'Salaries, rent, routine repairs, electricity charges.',
  },
  {
    term: 'Deferred Tax',
    aliases: ['dta', 'dtl', 'deferred tax asset', 'deferred tax liability'],
    category: 'Accounting',
    meaning: 'Tax effect of timing/temporary differences between accounting profit (book profit) and taxable profit (as per Income Tax Act). DTL arises when tax payable later is higher; DTA when future tax relief is expected.',
    reference: 'AS 22 / Ind AS 12',
    example: 'Higher WDV depreciation under Income Tax vs SLM in books creates DTL.',
  },
  {
    term: 'Goodwill',
    aliases: ['gw'],
    category: 'Accounting',
    meaning: 'Intangible asset representing the excess of purchase consideration over the fair value of net identifiable assets acquired in a business combination. Internally generated goodwill is NOT recognized.',
    reference: 'AS 14 / Ind AS 103 · AS 26',
    example: 'Paid ₹50Cr for net assets worth ₹42Cr → Goodwill ₹8Cr.',
  },
  {
    term: 'Going Concern',
    aliases: ['going-concern'],
    category: 'Accounting',
    meaning: 'Fundamental accounting assumption that an enterprise has neither the intention nor the necessity to liquidate or curtail operations materially in the foreseeable future (at least 12 months).',
    reference: 'AS 1 / Ind AS 1 · SA 570',
  },
  {
    term: 'Accrual',
    aliases: ['accrual basis', 'accrued'],
    category: 'Accounting',
    meaning: 'Recording revenues when earned and expenses when incurred, regardless of when cash is actually received or paid. Mandatory for companies under Section 128 of the Companies Act, 2013.',
    reference: 'AS 1 · Companies Act Sec. 128',
    example: 'Outstanding salary for March recorded in FY even if paid in April.',
  },
  {
    term: 'Matching Principle',
    aliases: ['matching concept', 'matching'],
    category: 'Accounting',
    meaning: 'Expenses incurred to generate a particular revenue must be recognized in the same accounting period in which that revenue is recognized.',
    reference: 'ICAI Conceptual Framework',
  },
  {
    term: 'Prudence',
    aliases: ['conservatism', 'prudence concept'],
    category: 'Accounting',
    meaning: 'Anticipate no unrealized profits, but provide for all probable known losses. Ensures assets and income are not overstated.',
    reference: 'AS 1 / Ind AS Conceptual Framework',
    example: 'Inventory valued at Cost or Net Realisable Value (NRV), whichever is lower.',
  },
  {
    term: 'Materiality',
    aliases: ['material'],
    category: 'Accounting',
    meaning: 'Information is material if its omission or misstatement could reasonably influence the economic decisions of users of financial statements. In Audit, sets the threshold for tolerable misstatement.',
    reference: 'AS 1 / Ind AS 1 · SA 320',
  },
  {
    term: 'NRV',
    aliases: ['net realisable value', 'net realizable value'],
    category: 'Accounting',
    meaning: 'Estimated selling price in the ordinary course of business less estimated costs of completion and estimated costs necessary to make the sale. Inventories are measured at lower of Cost and NRV.',
    reference: 'AS 2 / Ind AS 2',
  },
  {
    term: 'Trial Balance',
    aliases: ['tb'],
    category: 'Accounting',
    meaning: 'A statement listing the debit and credit balances of all ledger accounts on a specific date to verify arithmetical accuracy of double-entry posting before preparing financial statements.',
    reference: 'ICAI Accounting Fundamentals',
  },
  {
    term: 'Balance Sheet',
    aliases: ['statement of financial position', 'bs'],
    category: 'Accounting',
    meaning: 'Financial statement presenting Equity, Liabilities, and Assets of an entity as at a specific reporting date (typically 31st March in India).',
    reference: 'Companies Act 2013 Schedule III (Div I / II / III)',
  },
  {
    term: 'Ind AS',
    aliases: ['indian accounting standards'],
    category: 'Accounting',
    meaning: 'Indian Accounting Standards converged with IFRS, notified by the Ministry of Corporate Affairs (MCA) for specified companies (listed, net worth ≥ ₹250 Cr, etc.).',
    reference: 'Companies (Indian Accounting Standards) Rules, 2015',
  },
  {
    term: 'Fair Value',
    aliases: ['fv'],
    category: 'Accounting',
    meaning: 'The price that would be received to sell an asset or paid to transfer a liability in an orderly transaction between market participants at the measurement date.',
    reference: 'Ind AS 113',
  },
  {
    term: 'EPS',
    aliases: ['earnings per share', 'diluted eps', 'basic eps'],
    category: 'Accounting',
    meaning: 'Profit attributable to equity shareholders divided by the weighted average number of equity shares outstanding during the period. Diluted EPS adjusts for potential equity shares.',
    reference: 'AS 20 / Ind AS 33',
    example: 'PAT ₹10L − Pref Div ₹1L = ₹9L / 3L shares = ₹3.00 Basic EPS.',
  },
  {
    term: 'Lease',
    aliases: ['rou', 'right of use', 'lease liability'],
    category: 'Accounting',
    meaning: 'Contract conveying the right to control the use of an identified asset for a period of time in exchange for consideration. Under Ind AS 116, lessees recognize an ROU Asset and Lease Liability.',
    reference: 'AS 19 / Ind AS 116',
  },
  {
    term: 'EBITDA',
    aliases: ['ebit'],
    category: 'Accounting',
    meaning: 'Earnings Before Interest, Taxes, Depreciation, and Amortization — measures core operating profitability before capital structure and non-cash charges.',
    reference: 'Financial Analysis / Ratio Standard',
  },
  {
    term: 'Cash Flow',
    aliases: ['cash flow statement', 'cfs'],
    category: 'Accounting',
    meaning: 'Statement summarizing cash inflows and outflows during a period classified into Operating, Investing, and Financing activities.',
    reference: 'AS 3 / Ind AS 7',
  },

  // INCOME TAX INDIA
  {
    term: 'Assessment Year',
    aliases: ['ay'],
    category: 'Taxation',
    meaning: 'The 12-month period commencing on 1st April immediately following the Previous Year, in which income earned during the Previous Year is assessed to tax.',
    reference: 'Sec. 2(9), Income Tax Act, 1961',
    example: 'For PY 2025-26, the Assessment Year is AY 2026-27.',
  },
  {
    term: 'Previous Year',
    aliases: ['py', 'financial year', 'fy'],
    category: 'Taxation',
    meaning: 'The financial year (1st April to 31st March) immediately preceding the Assessment Year in which income is earned.',
    reference: 'Sec. 3, Income Tax Act, 1961',
  },
  {
    term: 'TDS',
    aliases: ['tax deducted at source'],
    category: 'Taxation',
    meaning: 'Tax required to be deducted by the payer at specified rates before making payments like salary (192), rent (194-I), contractor (194C), or professional fees (194J), and deposited with the Government.',
    reference: 'Chapter XVII-B, Income Tax Act, 1961',
    example: '10% TDS u/s 194J on professional/technical fees exceeding ₹30,000.',
  },
  {
    term: 'TCS',
    aliases: ['tax collected at source'],
    category: 'Taxation',
    meaning: 'Tax collected by the seller from the buyer at the time of sale/receipt on specified goods or transactions (e.g., scrap, motor vehicle > ₹10L, LRS, overseas tour packages).',
    reference: 'Sec. 206C, Income Tax Act, 1961',
  },
  {
    term: 'MAT',
    aliases: ['minimum alternate tax', 'amt'],
    category: 'Taxation',
    meaning: 'Minimum tax payable by companies (15% of Book Profit u/s 115JB, plus surcharge & cess) when normal tax payable is lower than 15% of Book Profit. Not applicable if opting for concessional regimes u/s 115BAA/115BAB.',
    reference: 'Sec. 115JB, Income Tax Act, 1961',
  },
  {
    term: 'Capital Gain',
    aliases: ['stcg', 'ltcg', 'capital gains'],
    category: 'Taxation',
    meaning: 'Profit arising from the transfer of a capital asset. Classified as Short-Term (STCG) or Long-Term (LTCG) based on holding period of the asset.',
    reference: 'Sec. 45–55, Income Tax Act, 1961',
  },
  {
    term: '80C',
    aliases: ['section 80c', 'sec 80c'],
    category: 'Taxation',
    meaning: 'Deduction up to ₹1,50,000 from Gross Total Income (under the Old Tax Regime) for eligible investments/payments like PPF, ELSS, LIC, EPF, NSC, tuition fees, and home loan principal.',
    reference: 'Sec. 80C, Income Tax Act, 1961',
  },
  {
    term: 'PAN',
    aliases: ['permanent account number'],
    category: 'Taxation',
    meaning: '10-character alphanumeric identifier issued by the Income Tax Department to track financial transactions and tax compliance.',
    reference: 'Sec. 139A, Income Tax Act, 1961',
  },
  {
    term: 'TAN',
    aliases: ['tax deduction account number'],
    category: 'Taxation',
    meaning: '10-character alphanumeric number mandatory for every person required to deduct or collect tax at source (TDS/TCS).',
    reference: 'Sec. 203A, Income Tax Act, 1961',
  },
  {
    term: 'Tax Audit',
    aliases: ['44ab', 'section 44ab'],
    category: 'Taxation',
    meaning: 'Audit of accounts conducted by a practicing Chartered Accountant when business turnover exceeds ₹1 Cr (₹10 Cr if cash receipts & payments ≤ 5%) or professional gross receipts exceed ₹50 Lakh (Form 3CA/3CB-3CD).',
    reference: 'Sec. 44AB, Income Tax Act, 1961',
  },
  {
    term: 'Transfer Pricing',
    aliases: ['alp', 'arm length price', 'arms length price'],
    category: 'Taxation',
    meaning: 'Pricing of international or specified domestic transactions between Associated Enterprises (AEs) so they reflect Arm’s Length Price (ALP) as between unrelated parties.',
    reference: 'Sec. 92–92F, Income Tax Act, 1961',
  },
  {
    term: 'HUF',
    aliases: ['hindu undivided family'],
    category: 'Taxation',
    meaning: 'A separate taxable person under the Income Tax Act consisting of all persons lineally descended from a common ancestor, including their wives and unmarried daughters.',
    reference: 'Sec. 2(31), Income Tax Act, 1961',
  },
  {
    term: 'Advance Tax',
    aliases: ['234b', '234c'],
    category: 'Taxation',
    meaning: 'Pay-as-you-earn income tax paid in installments (15%, 45%, 75%, 100%) during the financial year if estimated net tax liability exceeds ₹10,000.',
    reference: 'Sec. 207–211, Income Tax Act, 1961',
  },
  {
    term: 'DTAA',
    aliases: ['double taxation avoidance agreement'],
    category: 'Taxation',
    meaning: 'Bilateral treaty between India and another country to avoid or relieve double taxation of the same income in both jurisdictions.',
    reference: 'Sec. 90, Income Tax Act, 1961',
  },
  {
    term: 'Perquisite',
    aliases: ['perquisites', 'perk'],
    category: 'Taxation',
    meaning: 'Non-cash or cash-equivalent benefits provided by an employer to an employee in addition to regular salary (e.g., rent-free accommodation, motor car), taxable under Income from Salaries.',
    reference: 'Sec. 17(2), Income Tax Act, 1961',
  },

  // GST INDIA
  {
    term: 'ITC',
    aliases: ['input tax credit'],
    category: 'GST',
    meaning: 'Credit of GST paid on inward supplies of goods or services used in the course or furtherance of business, available to offset outward GST liability subject to conditions (tax invoice, receipt, GSTR-2B reflection, 180-day payment rule).',
    reference: 'Sec. 16 & 17, CGST Act, 2017',
  },
  {
    term: 'RCM',
    aliases: ['reverse charge', 'reverse charge mechanism'],
    category: 'GST',
    meaning: 'Mechanism where the liability to pay GST shifts from the supplier to the recipient of goods or services (e.g., GTA, legal services by advocate, import of services).',
    reference: 'Sec. 9(3) & 9(4), CGST Act, 2017',
  },
  {
    term: 'Composite Supply',
    aliases: ['composite'],
    category: 'GST',
    meaning: 'Two or more taxable supplies naturally bundled and supplied together in the ordinary course of business, where one is a principal supply. Taxed at the rate of the principal supply.',
    reference: 'Sec. 2(30) & Sec. 8, CGST Act, 2017',
    example: 'Goods sold with packing, freight, and insurance.',
  },
  {
    term: 'Mixed Supply',
    aliases: ['mixed'],
    category: 'GST',
    meaning: 'Two or more individual supplies made together for a single price that are NOT naturally bundled. Taxed at the HIGHEST applicable GST rate among them.',
    reference: 'Sec. 2(74) & Sec. 8, CGST Act, 2017',
    example: 'Diwali gift hamper with chocolates, sweets, and dry fruits for one price.',
  },
  {
    term: 'Zero Rated Supply',
    aliases: ['zero rated', 'export'],
    category: 'GST',
    meaning: 'Exports of goods/services or supplies to SEZ Developer/Unit. No GST on output (with LUT) and full ITC refund is allowed.',
    reference: 'Sec. 16, IGST Act, 2017',
  },
  {
    term: 'Exempt Supply',
    aliases: ['exempt'],
    category: 'GST',
    meaning: 'Supply of goods/services attracting Nil rate, wholly exempt by notification, or non-taxable supply. Input Tax Credit (ITC) is NOT available on exempt supplies.',
    reference: 'Sec. 2(47), CGST Act, 2017',
  },
  {
    term: 'HSN',
    aliases: ['sac', 'hsn code'],
    category: 'GST',
    meaning: 'Harmonized System of Nomenclature (HSN) for goods and Services Accounting Code (SAC) for services — used to classify supplies uniformly and determine GST rates.',
    reference: 'CGST Rules, Notification 78/2020',
  },
  {
    term: 'E-Way Bill',
    aliases: ['eway bill', 'eway'],
    category: 'GST',
    meaning: 'Electronic way bill generated on the GST portal before movement of goods valued above ₹50,000 (inter-state or specified intra-state limits).',
    reference: 'Rule 138, CGST Rules, 2017',
  },
  {
    term: 'GSTIN',
    aliases: ['gst number'],
    category: 'GST',
    meaning: '15-digit Goods and Services Tax Identification Number: 2-digit State Code + 10-digit PAN + entity code + Z + check digit.',
    reference: 'Sec. 25, CGST Act, 2017',
  },
  {
    term: 'Place of Supply',
    aliases: ['pos'],
    category: 'GST',
    meaning: 'Statutory rules determining whether a supply is intra-state (CGST + SGST) or inter-state (IGST), because GST is a destination-based consumption tax.',
    reference: 'Sec. 10–13, IGST Act, 2017',
  },
  {
    term: 'Blocked Credit',
    aliases: ['17(5)', 'section 17(5)'],
    category: 'GST',
    meaning: 'Inward supplies on which ITC is specifically disallowed under GST law (e.g., personal motor vehicles ≤ 13 seats, food & beverages, club membership, works contract for own immovable property).',
    reference: 'Sec. 17(5), CGST Act, 2017',
  },

  // AUDIT & ASSURANCE (ICAI SAs)
  {
    term: 'Audit Risk',
    aliases: ['inherent risk', 'control risk', 'detection risk'],
    category: 'Audit',
    meaning: 'Risk that an auditor expresses an inappropriate audit opinion when financial statements are materially misstated. AR = Inherent Risk × Control Risk × Detection Risk.',
    reference: 'SA 200',
  },
  {
    term: 'CARO',
    aliases: ['caro 2020'],
    category: 'Audit',
    meaning: 'Companies (Auditor’s Report) Order, 2020 — requires statutory auditors to report on 21 specific clauses including fixed assets, inventory, loans, statutory dues, fraud, and solvency.',
    reference: 'Sec. 143(11), Companies Act, 2013',
  },
  {
    term: 'Statutory Audit',
    aliases: ['company audit'],
    category: 'Audit',
    meaning: 'Mandatory independent examination of financial statements of every registered company by a practicing Chartered Accountant to express a true and fair view.',
    reference: 'Sec. 139–148, Companies Act, 2013',
  },
  {
    term: 'Internal Audit',
    aliases: ['internal auditor'],
    category: 'Audit',
    meaning: 'Independent appraisal of internal controls, risk management, and governance prescribed for specified listed, public, and private companies.',
    reference: 'Sec. 138, Companies Act, 2013 · SA 610',
  },
  {
    term: 'Audit Trail',
    aliases: ['edit log'],
    category: 'Audit',
    meaning: 'Chronological record (edit log) of every transaction created or altered in accounting software. Mandatory for Indian companies using accounting software since 1 April 2023.',
    reference: 'Rule 3(1), Companies (Accounts) Rules · Rule 11(g)',
  },
  {
    term: 'Vouching',
    aliases: ['voucher'],
    category: 'Audit',
    meaning: 'Examining documentary evidence (invoices, receipts, agreements) to establish the authenticity, accuracy, and authorization of recorded P&L transactions.',
    reference: 'ICAI Auditing Principles · SA 500',
  },
  {
    term: 'Verification',
    aliases: ['physical verification'],
    category: 'Audit',
    meaning: 'Establishing the existence, ownership, possession, valuation, and proper disclosure of assets and liabilities appearing in the Balance Sheet.',
    reference: 'SA 500 / SA 501',
  },
  {
    term: 'Sampling',
    aliases: ['audit sampling'],
    category: 'Audit',
    meaning: 'Applying audit procedures to less than 100% of items within a population so every sampling unit has a chance of selection to form a reasonable conclusion.',
    reference: 'SA 530',
  },
  {
    term: 'Written Representation',
    aliases: ['mrl', 'management representation'],
    category: 'Audit',
    meaning: 'Written statement by management confirming certain matters or supporting other audit evidence. It does NOT by itself constitute sufficient appropriate audit evidence.',
    reference: 'SA 580',
  },
  {
    term: 'Qualified Opinion',
    aliases: ['adverse opinion', 'disclaimer of opinion'],
    category: 'Audit',
    meaning: 'Modified audit opinion issued when misstatements are material but NOT pervasive, or when the auditor cannot obtain sufficient evidence for material (non-pervasive) items.',
    reference: 'SA 705',
  },
  {
    term: 'KAM',
    aliases: ['key audit matters'],
    category: 'Audit',
    meaning: 'Matters of most significance in the audit of financial statements of the current period, mandatory to be communicated in the audit report of listed entities.',
    reference: 'SA 701',
  },
  {
    term: 'ICFR',
    aliases: ['ifc', 'internal financial controls'],
    category: 'Audit',
    meaning: 'Internal Financial Controls over Financial Reporting — policies and procedures ensuring orderly conduct of business, safeguarding of assets, and reliable financial reporting.',
    reference: 'Sec. 143(3)(i), Companies Act, 2013',
  },

  // CORPORATE & ALLIED LAW
  {
    term: 'Related Party',
    aliases: ['rpt', 'related party transaction'],
    category: 'Corporate Law',
    meaning: 'Persons/entities connected with a company (directors, KMP, relatives, holding/subsidiary/associate). Transactions require Audit Committee/Board/Shareholder approval and disclosures.',
    reference: 'Sec. 2(76) & Sec. 188, Companies Act 2013 · Ind AS 24',
  },
  {
    term: 'Quorum',
    aliases: ['minimum attendance'],
    category: 'Corporate Law',
    meaning: 'Minimum number of members or directors required to be present to validly transact business at a General Meeting (5/15/30 for public; 2 for private) or Board Meeting (1/3rd or 2, whichever is higher).',
    reference: 'Sec. 103 & Sec. 174, Companies Act, 2013',
  },
  {
    term: 'CSR',
    aliases: ['corporate social responsibility'],
    category: 'Corporate Law',
    meaning: 'Mandatory spend of at least 2% of average net profits of the preceding 3 financial years on Schedule VII social activities for companies meeting Net Worth ≥ ₹500 Cr, Turnover ≥ ₹1,000 Cr, or Net Profit ≥ ₹5 Cr.',
    reference: 'Sec. 135, Companies Act, 2013',
  },
  {
    term: 'LLP',
    aliases: ['limited liability partnership'],
    category: 'Corporate Law',
    meaning: 'Separate legal entity combining the flexibility of a partnership with limited liability of partners. Statutory audit required if turnover > ₹40L or contribution > ₹25L.',
    reference: 'LLP Act, 2008',
  },
  {
    term: 'FEMA',
    aliases: ['foreign exchange'],
    category: 'Corporate Law',
    meaning: 'Foreign Exchange Management Act, 1999 — regulates cross-border payments, FDI, ECB, ODI, and current/capital account transactions in India through RBI.',
    reference: 'FEMA, 1999',
  },
  {
    term: 'IBC',
    aliases: ['insolvency', 'nclt', 'cirp'],
    category: 'Corporate Law',
    meaning: 'Insolvency and Bankruptcy Code, 2016 — consolidated framework for time-bound insolvency resolution (CIRP) of corporates and individuals, adjudicated by NCLT/DRT.',
    reference: 'IBC, 2016',
  },
  {
    term: 'Buyback',
    aliases: ['buy-back'],
    category: 'Corporate Law',
    meaning: 'Repurchase of its own fully paid-up shares by a company from existing shareholders out of free reserves, securities premium, or proceeds of fresh issue (max 25% of paid-up capital + free reserves).',
    reference: 'Sec. 68, Companies Act, 2013',
  },
  {
    term: 'Debenture',
    aliases: ['debentures', 'drr'],
    category: 'Corporate Law',
    meaning: 'Written debt instrument issued by a company acknowledging long-term borrowing with fixed coupon interest and redemption schedule.',
    reference: 'Sec. 71, Companies Act, 2013',
  },
  {
    term: 'Dividend',
    aliases: ['interim dividend', 'final dividend'],
    category: 'Corporate Law',
    meaning: 'Distribution of divisible profits to shareholders. Declared out of current/past free reserves after providing for depreciation.',
    reference: 'Sec. 123, Companies Act, 2013',
  },

  // COST & MANAGEMENT ACCOUNTING
  {
    term: 'Contribution',
    aliases: ['cm', 'pv ratio', 'p/v ratio'],
    category: 'Costing',
    meaning: 'Sales minus Variable Cost — the amount available to cover Fixed Costs and thereafter generate Profit. P/V Ratio = Contribution / Sales × 100.',
    reference: 'Marginal Costing (CA Inter Costing)',
    example: 'Sales ₹100, Variable Cost ₹60 → Contribution ₹40 (P/V 40%).',
  },
  {
    term: 'Break-Even Point',
    aliases: ['bep', 'break even'],
    category: 'Costing',
    meaning: 'Activity level where Total Revenue equals Total Cost (no profit, no loss). BEP (Units) = Fixed Cost / Contribution per unit.',
    reference: 'Marginal Costing / CVP Analysis',
  },
  {
    term: 'Standard Costing',
    aliases: ['variance', 'variance analysis'],
    category: 'Costing',
    meaning: 'Comparison of actual costs against predetermined standard costs to compute Material, Labour, Overhead, and Sales variances for management control.',
    reference: 'CA Inter & Final Costing',
  },
  {
    term: 'EOQ',
    aliases: ['economic order quantity'],
    category: 'Costing',
    meaning: 'Optimal order quantity minimizing total annual inventory ordering and carrying costs: √(2 × A × O / C).',
    reference: 'Material Costing',
  },
  {
    term: 'Absorption Costing',
    aliases: ['full costing'],
    category: 'Costing',
    meaning: 'Costing method where both variable AND fixed production overheads are absorbed into product cost for inventory valuation.',
    reference: 'AS 2 / Costing Standards',
  },
  {
    term: 'FIFO',
    aliases: ['first in first out'],
    category: 'Costing',
    meaning: 'Inventory valuation method assuming earliest purchased materials are issued/sold first. Permitted under AS 2 / Ind AS 2 (unlike LIFO, which is prohibited in India).',
    reference: 'AS 2 / Ind AS 2',
  },
  {
    term: 'LIFO',
    aliases: ['last in first out'],
    category: 'Costing',
    meaning: 'Inventory valuation method assuming most recent purchases are issued first. NOT permitted for financial reporting under AS 2 or Ind AS 2 in India.',
    reference: 'AS 2 / Ind AS 2 (Prohibited)',
  },

  // FINANCIAL MANAGEMENT
  {
    term: 'WACC',
    aliases: ['cost of capital', 'ko'],
    category: 'Finance',
    meaning: 'Weighted Average Cost of Capital — blended after-tax cost of all financing sources (Equity, Preference, Debt, Retained Earnings) weighted by market or book value proportions.',
    reference: 'CA Inter FM · Capital Structure',
  },
  {
    term: 'NPV',
    aliases: ['net present value'],
    category: 'Finance',
    meaning: 'Present value of future cash inflows discounted at WACC minus initial cash outlay. Accept project if NPV > 0.',
    reference: 'Capital Budgeting (FM)',
  },
  {
    term: 'IRR',
    aliases: ['internal rate of return'],
    category: 'Finance',
    meaning: 'The discount rate at which the Net Present Value (NPV) of a project equals zero. Accept if IRR > Cost of Capital (WACC).',
    reference: 'Capital Budgeting (FM)',
  },
  {
    term: 'Working Capital',
    aliases: ['nwc', 'net working capital'],
    category: 'Finance',
    meaning: 'Current Assets minus Current Liabilities — measures short-term liquidity and funds tied up in the operating cycle (Inventory + Receivables − Payables).',
    reference: 'CA Inter FM',
  },
  {
    term: 'Current Ratio',
    aliases: ['liquidity ratio'],
    category: 'Finance',
    meaning: 'Current Assets / Current Liabilities. Measures short-term solvency (ideal textbook benchmark is 2:1; mandatory disclosure in Schedule III).',
    reference: 'Schedule III Ratio Disclosure · FM',
  },
  {
    term: 'Debt-Equity Ratio',
    aliases: ['d/e ratio', 'leverage ratio', 'gearing'],
    category: 'Finance',
    meaning: 'Total Long-Term Debt divided by Shareholders’ Equity — indicates financial leverage and long-term solvency risk.',
    reference: 'Schedule III Ratio Disclosure · FM',
  },
  {
    term: 'Net Worth',
    aliases: ['shareholders equity', 'tangible net worth'],
    category: 'Finance',
    meaning: 'Paid-up share capital + reserves created out of profits + securities premium (minus accumulated losses, deferred expenditure, and miscellaneous expenditure not written off).',
    reference: 'Sec. 2(57), Companies Act, 2013',
  },
  {
    term: 'Turnover',
    aliases: ['revenue from operations'],
    category: 'Finance',
    meaning: 'Gross amount recognized from sale, supply, or distribution of goods or rendering of services during a financial year.',
    reference: 'Sec. 2(91), Companies Act, 2013 · Sec. 2(112) CGST',
  },
  {
    term: 'DSCR',
    aliases: ['debt service coverage ratio'],
    category: 'Finance',
    meaning: 'Earnings available for debt service divided by total interest and principal repayments due in the year. Key bank covenant ratio in India.',
    reference: 'Schedule III Ratio Disclosure · Project Finance',
  },
];

export const CA_DICT_CATEGORIES: Array<'All' | CADictCategory> = [
  'All',
  'Accounting',
  'Taxation',
  'GST',
  'Audit',
  'Corporate Law',
  'Costing',
  'Finance',
];

const CUSTOM_TERMS_KEY = 'bookit_ca_custom_terms_v1';

export function loadCustomCATerms(): CADictEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TERMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomCATerms(entries: CADictEntry[]): void {
  try {
    localStorage.setItem(CUSTOM_TERMS_KEY, JSON.stringify(entries));
  } catch {
    // ignore quota
  }
}

export function lookupCATerm(query: string, customEntries: CADictEntry[] = []): CADictEntry[] {
  const q = query.trim().toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
  const all = [...customEntries, ...CA_INDIA_DICTIONARY];
  if (!q) return all;

  const exact: CADictEntry[] = [];
  const prefix: CADictEntry[] = [];
  const partial: CADictEntry[] = [];

  for (const e of all) {
    const termL = e.term.toLowerCase();
    const aliases = (e.aliases || []).map((a) => a.toLowerCase());
    if (termL === q || aliases.includes(q)) {
      exact.push(e);
    } else if (termL.startsWith(q) || aliases.some((a) => a.startsWith(q))) {
      prefix.push(e);
    } else if (
      termL.includes(q) ||
      aliases.some((a) => a.includes(q)) ||
      e.meaning.toLowerCase().includes(q) ||
      e.reference.toLowerCase().includes(q)
    ) {
      partial.push(e);
    }
  }
  return [...exact, ...prefix, ...partial];
}
