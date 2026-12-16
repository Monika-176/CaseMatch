// Exact seed signatures keep historical test records out of operational lists.
// Missing provenance alone never excludes a record.
const excludedCases = [
  { source: { $ne: 'PUBLIC_REFERENCE' }, 'status_history.actor_id': 'CONTROLLED_FIXTURE' },
  { source: 'SYNTHETIC', title: 'Synthetic original proceeding', description: 'Controlled fictional disposed appeal fixture; not a public record.' },
  { source: null, title: "State vs Suresh Kumar — Residential Theft", description: "The accused was found in possession of stolen jewelry and cash traced to a residential burglary at Anna Nagar." },
  { source: null, title: "Lakshmi Devi vs Municipal Corporation — Property Dispute", description: "The petitioner claims unlawful encroachment on registered property at Gandhi Road." },
  { source: null, title: "State vs Rajesh Verma — Commercial Burglary Attempt", description: "Attempted break-in at a jewellery showroom on Marina Beach Road; CCTV footage and fingerprints collected." },
  { source: null, title: "Rajesh Verma vs Landlord — Security Deposit Recovery", description: "Tenant seeks recovery of ₹1,20,000 security deposit withheld by the landlord after vacating the premises." },
  { source: null, title: "Suresh Kumar vs Builder — Delayed Flat Possession", description: "Buyer seeks compensation for a 2-year delay in handing over possession of a flat in Velachery." },
  { source: null, title: "State vs Rajesh Verma — Signal Jumping & Rash Driving", description: "Accused jumped a red signal at high speed and damaged a parked two-wheeler." },
  { source: null, title: "Lakshmi Devi vs Insurance Co. — Claim Rejection", description: "Health insurance claim for surgery rejected citing pre-existing condition not disclosed." },
  { source: null, title: "Suresh Kumar vs Employer — Unpaid Wages", description: "Worker claims 4 months of unpaid wages and gratuity from a textile unit in Ambattur." },
  { source: null, title: "Lakshmi Devi vs Neighbour — Boundary Wall Dispute", description: "Neighbour constructed a wall encroaching 2 feet into the petitioner's plot." },
  { source: null, title: "Rajesh Verma vs Online Seller — Fraudulent Sale", description: "Paid ₹45,000 for a laptop through an online marketplace; seller delivered an empty box." },
];
const visibleCases = { $nor: excludedCases };
module.exports = { visibleCases, excludedCases };
