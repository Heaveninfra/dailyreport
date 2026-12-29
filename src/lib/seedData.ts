import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';

/**
 * Seeds sample sites, contractors, rates, opening balance, and labour entries
 * strictly grounded in the user's attached PDF (BN Square May-26 Bharat Depart)
 * and Excel screenshot (Aditya Heaven, Virasat, Vedant Skyway Dec-26).
 * Triggered ONLY by explicit admin click — never on mount.
 */
export async function seedSampleData(user: User): Promise<void> {
  const uid = user.uid;
  const email = (user.email || '').toLowerCase();
  const displayName = user.displayName || 'Mahendra (Admin)';

  try {
    const batch = writeBatch(db);

    // Sites from user's attached PDF + Excel
    const sites = [
      { id: 'bn_square', name: 'BN Square', location: 'Ahmedabad', code: 'BNS', blocks: ['A', 'B', 'Common'] },
      { id: 'aditya_heaven', name: 'Aditya Heaven', location: 'Ahmedabad', code: 'ADH', blocks: ['A', 'B', 'C'] },
      { id: 'virasat', name: 'Virasat', location: 'Ahmedabad', code: 'VRS', blocks: ['A', 'B', 'C'] },
      { id: 'vedant_skyway', name: 'Vedant Skyway', location: 'Ahmedabad', code: 'VSK', blocks: ['A', 'B'] },
    ];

    for (const s of sites) {
      batch.set(doc(db, 'sites', s.id), {
        name: s.name,
        location: s.location,
        code: s.code,
        status: 'active',
        blocks: s.blocks,
        assignedEmails: [],
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Contractors + exact rates (Bharat Depart 450/420 from PDF!)
    const contractors = [
      { id: 'bharat_depart', name: 'Bharat Depart', trade: 'General Labour', sd: 450, sn: 450, hd: 420, hn: 420 },
      { id: 'raju', name: 'Raju', trade: 'Cleaning', sd: 500, sn: 550, hd: 420, hn: 450 },
      { id: 'shailesh_shu', name: 'Shailesh Shu', trade: 'Shuttering', sd: 650, sn: 700, hd: 450, hn: 500 },
      { id: 'dipak', name: 'Dipak', trade: 'Steel / Bar Bending', sd: 650, sn: 700, hd: 450, hn: 500 },
      { id: 'naka', name: 'Naka', trade: 'Shuttering', sd: 600, sn: 650, hd: 430, hn: 480 },
      { id: 'kamlesh', name: 'Kamlesh', trade: 'Masonry / Plaster', sd: 700, sn: 750, hd: 450, hn: 500 },
    ];

    for (const c of contractors) {
      batch.set(doc(db, 'contractors', c.id), {
        name: c.name,
        trade: c.trade,
        status: 'active',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'contractorRates', c.id), {
        contractorId: c.id,
        contractorName: c.name,
        phone: '',
        skilledDayRate: c.sd,
        skilledNightRate: c.sn,
        helperDayRate: c.hd,
        helperNightRate: c.hn,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }

    // Opening balance from PDF: BN Square / Bharat Depart = 36,015 as of May-26
    batch.set(doc(db, 'openingBalances', 'bn_square_bharat_depart'), {
      siteId: 'bn_square',
      contractorId: 'bharat_depart',
      amount: 36015,
      asOfMonth: '2026-05',
      note: 'Opening balance carried forward (May-26 ledger)',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });

    // Exact rows from user's Excel screenshot (01-12-2026) + a 3rd floor cleaning row example
    const decEntries = [
      { id: 'e_dec_1', siteId: 'aditya_heaven', siteName: 'Aditya Heaven', date: '2026-12-01', contractorId: 'raju', contractorName: 'Raju', duty: 'Day', skilled: 1, helper: 4, block: 'A', floor: '1st', work: 'Cleaning', debitTo: 'HI', tiffin: 0, payment: 0, remark: '' },
      { id: 'e_dec_2', siteId: 'aditya_heaven', siteName: 'Aditya Heaven', date: '2026-12-01', contractorId: 'raju', contractorName: 'Raju', duty: 'Day', skilled: 1, helper: 3, block: 'A', floor: 'Ground Floor', work: 'Chipping', debitTo: 'Ramjan Steel', tiffin: 0, payment: 0, remark: '' },
      { id: 'e_dec_3', siteId: 'aditya_heaven', siteName: 'Aditya Heaven', date: '2026-12-01', contractorId: 'shailesh_shu', contractorName: 'Shailesh Shu', duty: 'Day', skilled: 5, helper: 5, block: 'B', floor: '2nd', work: 'Shuttering', debitTo: 'HI', tiffin: 0, payment: 100, remark: '' },
      { id: 'e_dec_4', siteId: 'virasat', siteName: 'Virasat', date: '2026-12-01', contractorId: 'dipak', contractorName: 'Dipak', duty: 'Day', skilled: 5, helper: 6, block: 'C', floor: '5th', work: 'Steel', debitTo: 'HI', tiffin: 2, payment: 500, remark: '' },
      { id: 'e_dec_5', siteId: 'virasat', siteName: 'Virasat', date: '2026-12-01', contractorId: 'naka', contractorName: 'Naka', duty: 'Day', skilled: 2, helper: 2, block: 'A', floor: '6th', work: 'Shuttering', debitTo: 'Semsing', tiffin: 0, payment: 7000, remark: '' },
      { id: 'e_dec_6', siteId: 'aditya_heaven', siteName: 'Aditya Heaven', date: '2026-12-01', contractorId: 'raju', contractorName: 'Raju', duty: 'Night', skilled: 1, helper: 2, block: 'A', floor: '1st', work: 'Cleaning', debitTo: 'HI', tiffin: 2, payment: 0, remark: '' },
      { id: 'e_dec_7', siteId: 'vedant_skyway', siteName: 'Vedant Skyway', date: '2026-12-01', contractorId: 'kamlesh', contractorName: 'Kamlesh', duty: 'Day', skilled: 5, helper: 5, block: 'B', floor: '10th', work: 'Masonry', debitTo: 'Client', tiffin: 0, payment: 0, remark: 'Bathroom' },
      { id: 'e_dec_8', siteId: 'aditya_heaven', siteName: 'Aditya Heaven', date: '2026-12-02', contractorId: 'raju', contractorName: 'Raju', duty: 'Day', skilled: 1, helper: 3, block: 'A', floor: '3rd', work: 'Cleaning', debitTo: 'HI', tiffin: 0, payment: 1000, remark: 'Slab debris cleaning' },
    ];

    // Exact BN Square May-26 Bharat Depart ledger rows from the attached PDF!
    const mayPdfDays: { d: string; sd: number; sn: number; hd: number; hn: number; adv: number }[] = [
      { d: '2026-05-01', sd: 2, sn: 0, hd: 1, hn: 0, adv: 0 },
      { d: '2026-05-02', sd: 3, sn: 1.5, hd: 2, hn: 1, adv: 0 },
      { d: '2026-05-03', sd: 3, sn: 1, hd: 2, hn: 1, adv: 0 },
      { d: '2026-05-04', sd: 3, sn: 0, hd: 2, hn: 0, adv: 5000 },
      { d: '2026-05-05', sd: 1, sn: 1, hd: 1, hn: 3, adv: 0 },
      { d: '2026-05-06', sd: 3, sn: 0.5, hd: 3, hn: 2, adv: 1500 },
      { d: '2026-05-07', sd: 2, sn: 0, hd: 3, hn: 0, adv: 0 },
      { d: '2026-05-08', sd: 1, sn: 0, hd: 3, hn: 0, adv: 0 },
      { d: '2026-05-09', sd: 1, sn: 1, hd: 4, hn: 0, adv: 0 },
      { d: '2026-05-10', sd: 1, sn: 0, hd: 4, hn: 0, adv: 0 },
      { d: '2026-05-11', sd: 1, sn: 0.5, hd: 4, hn: 2, adv: 6000 },
      { d: '2026-05-12', sd: 1, sn: 0, hd: 4, hn: 0, adv: 0 },
      { d: '2026-05-13', sd: 1, sn: 0, hd: 4, hn: 0, adv: 0 },
      { d: '2026-05-14', sd: 1, sn: 0.5, hd: 4, hn: 1, adv: 0 },
      { d: '2026-05-15', sd: 1, sn: 0.5, hd: 4, hn: 2, adv: 0 },
      { d: '2026-05-16', sd: 1, sn: 0, hd: 4, hn: 0, adv: 0 },
      { d: '2026-05-17', sd: 1, sn: 0, hd: 4, hn: 0, adv: 0 },
      { d: '2026-05-18', sd: 0, sn: 0, hd: 0, hn: 0, adv: 30000 },
      { d: '2026-05-31', sd: 2, sn: 0, hd: 1, hn: 0, adv: 1500 },
    ];

    await batch.commit();

    const entryBatch = writeBatch(db);

    for (const e of decEntries) {
      entryBatch.set(doc(db, 'sites', e.siteId, 'entries', e.id), {
        siteId: e.siteId,
        siteName: e.siteName,
        date: e.date,
        monthKey: e.date.slice(0, 7),
        contractorId: e.contractorId,
        contractorName: e.contractorName,
        duty: e.duty,
        skilledCount: e.skilled,
        helperCount: e.helper,
        block: e.block,
        floor: e.floor,
        workType: e.work,
        debitTo: e.debitTo,
        tiffinCount: e.tiffin,
        paymentAmount: e.payment,
        remark: e.remark,
        entryLocked: true,
        editedByAdmin: false,
        createdBy: uid,
        createdByEmail: email,
        createdByName: displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const row of mayPdfDays) {
      const dayNum = row.d.slice(-2);
      if (row.sd > 0 || row.hd > 0 || (row.sn === 0 && row.hn === 0 && row.adv > 0)) {
        entryBatch.set(doc(db, 'sites', 'bn_square', 'entries', `may_d_${dayNum}`), {
          siteId: 'bn_square',
          siteName: 'BN Square',
          date: row.d,
          monthKey: '2026-05',
          contractorId: 'bharat_depart',
          contractorName: 'Bharat Depart',
          duty: 'Day',
          skilledCount: row.sd,
          helperCount: row.hd,
          block: 'Common',
          floor: 'All / General',
          workType: row.sd === 0 && row.hd === 0 ? 'Advance / Payment Only' : 'Cleaning',
          tiffinCount: 0,
          paymentAmount: row.adv,
          remark: '',
          entryLocked: true,
          editedByAdmin: false,
          createdBy: uid,
          createdByEmail: email,
          createdByName: displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (row.sn > 0 || row.hn > 0) {
        entryBatch.set(doc(db, 'sites', 'bn_square', 'entries', `may_n_${dayNum}`), {
          siteId: 'bn_square',
          siteName: 'BN Square',
          date: row.d,
          monthKey: '2026-05',
          contractorId: 'bharat_depart',
          contractorName: 'Bharat Depart',
          duty: 'Night',
          skilledCount: row.sn,
          helperCount: row.hn,
          block: 'Common',
          floor: 'All / General',
          workType: 'Cleaning',
          tiffinCount: 0,
          paymentAmount: 0,
          remark: '',
          entryLocked: true,
          editedByAdmin: false,
          createdBy: uid,
          createdByEmail: email,
          createdByName: displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    entryBatch.set(doc(db, 'appMeta', 'seedStatus'), {
      seeded: true,
      seededBy: uid,
      seededAt: serverTimestamp(),
    });

    await entryBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
  }
}
