# Live scan authorisation (draft form)

**Status:** draft by LTM under W-D20, 28 Dec 2026 (W6C-REVIEW V22). **Counsel must approve the wording before any client signs it** (W6C-REVIEW section 4, item 3). Until then it is used only for LTM's own sandbox scans.

**How it is used.**
- The client signs this form before LTM records the authorisation in Well-Architected IQ.
- The consultant records the form's reference and the SHA-256 digest of the signed file. The page works out the digest in the browser, and the file is not uploaded.
- LTM keeps the signed file with the engagement records, not in the product.
- The reference appears in the setup file or script header, in the authorisation record and on every scan receipt.

---

## LTM Well-Architected IQ: authorisation of a live configuration scan

**Reference:** ____________________ (for example LTM-WAIQ-AUTH-0042)

### 1. The parties

- **Client** (legal entity): ______________________________________
- **Entities whose accounts are in scope**, if other than the client: ______________________________________
- **LTM**: [LTM legal entity, to be completed by LTM], acting under the engagement [statement of work reference].

### 2. What is authorised

| Item | Entry |
|---|---|
| Cloud | AWS / Microsoft Azure / Google Cloud |
| Scope | AWS account id / Entra tenant id / Google Cloud organisation id: ______________ |
| Access | Read-only, through the setup file or script LTM provides for this authorisation, version or SHA-256: ______________ |
| Billing checks | Included / not included |
| Window | 14 days from the date of signature |
| Number of scans | At most five |
| Purpose | A Well-Architected IQ posture review for the engagement above, and nothing else |

### 3. What LTM does with the access

- LTM's scan job runs in AWS Mumbai (ap-south-1), India. It reads the configuration of the scope above through the read-only access.
- That configuration includes resource names, tags and identity details such as user names and policy members, which can be personal data.
- The job reduces the configuration in memory to counts and yes/no facts, and keeps none of it.
- The result holds no resource names, identifiers, tag values, data contents or billing line items. The scope id is replaced by a keyed hash.
- LTM keeps, in AWS Mumbai:
  - this authorisation (the authoriser's name and role, the date, this reference and the hashed scope) and a record of each scan, for 24 months;
  - the scan job's logs, which hold no identifiers, for one year;
  - the signed result until the consultant collects it, for at most 24 hours.

  Deleted items remain in encrypted database backups for up to 7 days.
- No credential is stored. The client creates the access itself, and no secret, password, certificate or key is created.
- The data handling statement shown in the product, version ______________, gives the details.

### 4. Ending access

- The client may end access at any time. The setup file and the teardown script say how.
- Access tokens already issued can stay valid until they expire: up to one hour on AWS, 90 minutes on Azure and 30 minutes on Google Cloud.
- On Google Cloud the grants also end on their own when this authorisation ends.

### 5. The authoriser's statement

I confirm that:
- I am authorised by the client to permit this access.
- The client, or the entities named in section 1, own or control the accounts in scope.
- I can authorise access to every subscription, folder or project within that scope.
- None of these entities is:
  - a government entity or critical national infrastructure operator in Saudi Arabia, the UAE or Qatar;
  - a financial institution regulated in those countries;
  - under a contract or regulator that restricts processing of its configuration data outside its country;

  unless a clearance is recorded here: ______________________________________

| | |
|---|---|
| Name | |
| Role | |
| Signature | |
| Date | |

---

**Notes for counsel** (not part of the form):
- Is it sufficient under computer misuse law in the UK (CMA 1990 s.17(5)), the EU (Directive 2013/40/EU Art. 3), the US, India, Saudi Arabia, the UAE and Qatar?
- Signatory authority, and multi-entity scope.
- The notice to the authoriser about their name (GDPR Art. 13).
- Whether the form, the engagement contract or both should carry the processor terms and transfer safeguards for India (W6C-REVIEW V2).
