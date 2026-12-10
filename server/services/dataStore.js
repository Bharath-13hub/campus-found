import crypto from 'crypto';
import { env } from '../config/env.js';
import { firestoreDb, isFirebaseAdminReady } from '../config/firebaseAdmin.js';
import { DEFAULT_CAMPUS_LOCATIONS } from '../config/campusLocations.js';

function newId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function nowIso() {
  return new Date().toISOString();
}

function daysAgoIso(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

function createInitialDemoState() {
  const createdAtBase = new Date(Date.now() - 4 * 86400000).toISOString();

  const users = [
    {
      uid: 'demo_student_maya',
      email: 'maya.patel@campus.edu',
      displayName: 'Maya Patel',
      department: 'Computer Science',
      studentYear: 'Junior',
      role: 'student',
      notifyInApp: true,
      notifyEmail: false,
      isDemo: true,
      createdAt: createdAtBase
    },
    {
      uid: 'demo_student_liam',
      email: 'liam.chen@campus.edu',
      displayName: 'Liam Chen',
      department: 'Mechanical Engineering',
      studentYear: 'Sophomore',
      role: 'student',
      notifyInApp: true,
      notifyEmail: false,
      isDemo: true,
      createdAt: createdAtBase
    },
    {
      uid: 'demo_admin_elena',
      email: 'elena.ross@campus.edu',
      displayName: 'Elena Ross (Campus Safety Admin)',
      department: 'Student Affairs & Campus Safety',
      studentYear: 'Staff',
      role: 'admin',
      notifyInApp: true,
      notifyEmail: true,
      isDemo: true,
      createdAt: createdAtBase
    }
  ];

  const reports = [
    {
      id: 'rep_lost_101',
      type: 'lost',
      ownerId: 'demo_student_maya',
      ownerName: 'Maya Patel',
      title: 'Space Gray MacBook Air 13" in Navy Sleeve',
      category: 'Electronics',
      description: 'Lost a 13-inch Space Gray MacBook Air inside a padded navy zip sleeve near the second-floor quiet study tables. Has a small circular robotics club sticker near the bottom corner of the lid.',
      incidentDate: daysAgoIso(2),
      locationId: 'main-library',
      locationText: 'Main Library (Memorial Hall)',
      locationDetail: '2nd floor quiet zone near north windows',
      color: 'Space Gray / Navy',
      brand: 'Apple',
      distinctiveFeatures: 'Robotics club sticker on lid, navy fabric sleeve',
      imageUrl: '',
      status: 'possible_match',
      aiSuggestedAttributes: null,
      isDemo: true,
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 86400000).toISOString()
    },
    {
      id: 'rep_found_201',
      type: 'found',
      ownerId: 'demo_student_liam',
      ownerName: 'Liam Chen',
      title: 'Apple Laptop in Dark Blue Padded Case',
      category: 'Electronics',
      description: 'Found a gray Apple laptop inside a dark blue zippered sleeve left on a study desk at Memorial Library. Turned in to the library front desk for safekeeping.',
      incidentDate: daysAgoIso(1),
      locationId: 'main-library',
      locationText: 'Memorial Library',
      locationDetail: '2nd floor study desk',
      color: 'Gray / Dark Blue',
      brand: 'Apple',
      distinctiveFeatures: 'Sticker on top lid, padded zip sleeve',
      imageUrl: '',
      status: 'possible_match',
      aiSuggestedAttributes: {
        suggestedByAi: true,
        userReviewed: true,
        itemType: 'Laptop',
        color: 'Space Gray',
        brand: 'Apple',
        features: ['dark blue sleeve', 'circular sticker']
      },
      isDemo: true,
      createdAt: new Date(Date.now() - 1 * 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 20 * 3600000).toISOString()
    },
    {
      id: 'rep_found_202',
      type: 'found',
      ownerId: 'demo_student_liam',
      ownerName: 'Liam Chen',
      title: 'Matte Black Hydro Flask 32oz Water Bottle',
      category: 'Bottles & Gear',
      description: 'Found a matte black insulated 32oz water bottle with mountain trail decals near the Student Union coffee counter.',
      incidentDate: daysAgoIso(3),
      locationId: 'student-union',
      locationText: 'Student Union & Dining Commons',
      locationDetail: 'Espresso bar seating',
      color: 'Black',
      brand: 'Hydro Flask',
      distinctiveFeatures: 'Mountain decals, dent near base',
      imageUrl: '',
      status: 'verification_pending',
      aiSuggestedAttributes: null,
      isDemo: true,
      createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 12 * 3600000).toISOString()
    },
    {
      id: 'rep_lost_102',
      type: 'lost',
      ownerId: 'demo_student_maya',
      ownerName: 'Maya Patel',
      title: 'Student Campus ID & Silver Dorm Keyring',
      category: 'IDs & Cards',
      description: 'Dropped a clear cardholder attached to a silver carabiner with two brass keys somewhere along the walkway between Science Center and Engineering Hall.',
      incidentDate: daysAgoIso(4),
      locationId: 'science-center',
      locationText: 'STEM & Science Center',
      locationDetail: 'Walkway toward Engineering Hall',
      color: 'Silver / Clear',
      brand: '',
      distinctiveFeatures: 'Clear lanyard sleeve + silver carabiner',
      imageUrl: '',
      status: 'reported',
      aiSuggestedAttributes: null,
      isDemo: true,
      createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 4 * 86400000).toISOString()
    },
    {
      id: 'rep_found_203',
      type: 'found',
      ownerId: 'demo_admin_elena',
      ownerName: 'Campus Safety Desk',
      title: 'TI-84 Plus CE Graphing Calculator',
      category: 'Electronics',
      description: 'Turned in to Campus Safety after Physics 201 lecture. Black protective slide cover attached.',
      incidentDate: daysAgoIso(6),
      locationId: 'science-center',
      locationText: 'STEM & Science Center',
      locationDetail: 'Lecture Hall B podium',
      color: 'Black',
      brand: 'Texas Instruments',
      distinctiveFeatures: 'Name initials etched faintly on back cover',
      imageUrl: '',
      status: 'recovered',
      aiSuggestedAttributes: null,
      isDemo: true,
      createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 86400000).toISOString()
    }
  ];

  const reportPrivate = {
    rep_lost_101: {
      reportId: 'rep_lost_101',
      ownerId: 'demo_student_maya',
      verificationPrompt: 'What sticker or wallpaper appears on the device?',
      privateIdentifier: 'Login screen shows Maya P. and sticker says "Campus Bots 2026"',
      handoffPreference: 'Library front desk or Campus Safety office'
    },
    rep_found_201: {
      reportId: 'rep_found_201',
      ownerId: 'demo_student_liam',
      verificationPrompt: 'Describe the exact text on the lid sticker and the item inside the front sleeve pocket.',
      privateIdentifier: 'Sticker says "Campus Bots 2026"; USB-C dongle inside front pocket',
      handoffPreference: 'Memorial Library Lost & Found desk'
    },
    rep_found_202: {
      reportId: 'rep_found_202',
      ownerId: 'demo_student_liam',
      verificationPrompt: 'Which national park decal is on the back side of the bottle?',
      privateIdentifier: 'Yosemite Half Dome green sticker',
      handoffPreference: 'Student Union Info Desk'
    },
    rep_found_203: {
      reportId: 'rep_found_203',
      ownerId: 'demo_admin_elena',
      verificationPrompt: 'What two initials are etched on the back slide cover?',
      privateIdentifier: 'Initials "J.K."',
      handoffPreference: 'Campus Safety Office Room 104'
    }
  };

  const matchSuggestions = [
    {
      id: 'match_demo_1',
      lostReportId: 'rep_lost_101',
      foundReportId: 'rep_found_201',
      participantIds: ['demo_student_maya', 'demo_student_liam'],
      score: 89,
      confidenceLabel: 'High',
      explanation: 'Strong alignment across Electronics category, Apple brand, sticker & navy sleeve details, Memorial Library location, and 1-day date proximity.',
      factors: [
        { name: 'Category & Type', points: 25, max: 25, detail: 'Both categorized under Electronics' },
        { name: 'Description & Attributes', points: 29, max: 35, detail: 'Shared terms: apple, laptop, sleeve, sticker, gray' },
        { name: 'Smart Location', points: 25, max: 25, detail: 'Same/equivalent location (Main Library (Memorial Hall))' },
        { name: 'Smart Date Window', points: 10, max: 15, detail: '1 day apart (within 14-day window)' }
      ],
      status: 'suggested',
      isDemo: true,
      createdAt: new Date(Date.now() - 20 * 3600000).toISOString()
    }
  ];

  const claims = [
    {
      id: 'claim_demo_1',
      reportId: 'rep_found_202',
      reportOwnerId: 'demo_student_liam',
      matchedLostReportId: null,
      claimantId: 'demo_student_maya',
      claimantName: 'Maya Patel',
      ownershipProof: 'My black Hydro Flask has a green Yosemite Half Dome sticker on the back and a small dent near the bottom rim from dropping it outside the gym.',
      distinctiveDetail: 'Chug cap lid with paracord loop',
      preferredContact: 'maya.patel@campus.edu',
      status: 'verification_pending',
      reviewerNote: 'Checking sticker details with Student Union desk.',
      reviewedBy: 'demo_admin_elena',
      isDemo: true,
      createdAt: new Date(Date.now() - 16 * 3600000).toISOString(),
      updatedAt: new Date(Date.now() - 12 * 3600000).toISOString()
    }
  ];

  const recoveries = [
    {
      id: 'rec_demo_1',
      reportId: 'rep_found_202',
      claimId: 'claim_demo_1',
      participantIds: ['demo_student_maya', 'demo_student_liam'],
      currentState: 'verification_pending',
      handoffLocation: 'Student Union Info Desk',
      history: [
        { state: 'reported', timestamp: new Date(Date.now() - 3 * 86400000).toISOString(), actor: 'Liam Chen', note: 'Found item report submitted.' },
        { state: 'claim_submitted', timestamp: new Date(Date.now() - 16 * 3600000).toISOString(), actor: 'Maya Patel', note: 'Private ownership claim submitted.' },
        { state: 'verification_pending', timestamp: new Date(Date.now() - 12 * 3600000).toISOString(), actor: 'Elena Ross', note: 'Staff reviewing identifying decal evidence.' }
      ],
      isDemo: true,
      createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 12 * 3600000).toISOString()
    },
    {
      id: 'rec_demo_2',
      reportId: 'rep_found_203',
      claimId: null,
      participantIds: ['demo_admin_elena'],
      currentState: 'recovered',
      handoffLocation: 'Campus Safety Office Room 104',
      history: [
        { state: 'reported', timestamp: new Date(Date.now() - 6 * 86400000).toISOString(), actor: 'Campus Safety Desk', note: 'Calculator logged at Campus Safety.' },
        { state: 'claim_submitted', timestamp: new Date(Date.now() - 3 * 86400000).toISOString(), actor: 'Student Owner', note: 'Ownership claim received.' },
        { state: 'ready_for_return', timestamp: new Date(Date.now() - 2 * 86400000).toISOString(), actor: 'Elena Ross', note: 'Initials verified. Ready for pickup.' },
        { state: 'recovered', timestamp: new Date(Date.now() - 1 * 86400000).toISOString(), actor: 'Elena Ross', note: 'Signed return confirmed with student ID.' }
      ],
      isDemo: true,
      createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 86400000).toISOString()
    }
  ];

  const notifications = [
    {
      id: 'notif_demo_1',
      userId: 'demo_student_maya',
      type: 'match_alert',
      title: 'High-Confidence AI Match Suggestion (89%)',
      message: 'A found item ("Apple Laptop in Dark Blue Padded Case") at Memorial Library closely matches your lost MacBook Air report.',
      relatedReportId: 'rep_found_201',
      read: false,
      isDemo: true,
      createdAt: new Date(Date.now() - 20 * 3600000).toISOString()
    },
    {
      id: 'notif_demo_2',
      userId: 'demo_student_maya',
      type: 'claim_update',
      title: 'Claim Under Verification',
      message: 'An administrator is verifying your ownership details for "Matte Black Hydro Flask 32oz Water Bottle".',
      relatedReportId: 'rep_found_202',
      read: false,
      isDemo: true,
      createdAt: new Date(Date.now() - 12 * 3600000).toISOString()
    }
  ];

  const auditEvents = [
    {
      id: 'audit_demo_1',
      actorId: 'demo_admin_elena',
      actorName: 'Elena Ross',
      action: 'CLAIM_VERIFICATION_STARTED',
      targetType: 'claim',
      targetId: 'claim_demo_1',
      summary: 'Moved claim for Matte Black Hydro Flask to verification_pending.',
      timestamp: new Date(Date.now() - 12 * 3600000).toISOString()
    },
    {
      id: 'audit_demo_2',
      actorId: 'demo_admin_elena',
      actorName: 'Elena Ross',
      action: 'ITEM_MARKED_RECOVERED',
      targetType: 'report',
      targetId: 'rep_found_203',
      summary: 'Verified owner ID and marked TI-84 Plus CE Calculator as recovered.',
      timestamp: new Date(Date.now() - 1 * 86400000).toISOString()
    }
  ];

  return {
    users,
    reports,
    reportPrivate,
    images: [],
    matchSuggestions,
    claims,
    notifications,
    recoveries,
    auditEvents,
    campusLocations: structuredClone(DEFAULT_CAMPUS_LOCATIONS)
  };
}

class DataStore {
  constructor() {
    this.demo = createInitialDemoState();
  }

  get mode() {
    if (isFirebaseAdminReady) return 'firebase';
    if (env.demoModeFlag) return 'demo';
    return 'unconfigured';
  }

  // -------------------- USERS --------------------
  async getUserById(uid) {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('users').doc(uid).get();
      return snap.exists ? { uid: snap.id, ...snap.data() } : null;
    }
    return this.demo.users.find((u) => u.uid === uid) || null;
  }

  async getUserByEmail(email) {
    const norm = String(email || '').trim().toLowerCase();
    if (this.mode === 'firebase') {
      const q = await firestoreDb.collection('users').where('email', '==', norm).limit(1).get();
      if (q.empty) return null;
      const doc = q.docs[0];
      return { uid: doc.id, ...doc.data() };
    }
    return this.demo.users.find((u) => u.email.toLowerCase() === norm) || null;
  }

  async upsertUser(user) {
    const record = {
      ...user,
      email: String(user.email || '').toLowerCase(),
      updatedAt: nowIso(),
      createdAt: user.createdAt || nowIso()
    };
    if (this.mode === 'firebase') {
      await firestoreDb.collection('users').doc(record.uid).set(record, { merge: true });
      return record;
    }
    const idx = this.demo.users.findIndex((u) => u.uid === record.uid);
    if (idx >= 0) {
      this.demo.users[idx] = { ...this.demo.users[idx], ...record };
      return this.demo.users[idx];
    }
    this.demo.users.push(record);
    return record;
  }

  // -------------------- CAMPUS LOCATIONS --------------------
  async listCampusLocations() {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('campusLocations').get();
      if (!snap.empty) {
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      return DEFAULT_CAMPUS_LOCATIONS;
    }
    return this.demo.campusLocations;
  }

  async saveCampusLocation(loc) {
    const record = {
      id: loc.id || newId('loc'),
      name: loc.name,
      zone: loc.zone || 'Campus',
      aliases: Array.isArray(loc.aliases) ? loc.aliases : [],
      nearby: Array.isArray(loc.nearby) ? loc.nearby : []
    };
    if (this.mode === 'firebase') {
      await firestoreDb.collection('campusLocations').doc(record.id).set(record, { merge: true });
      return record;
    }
    const idx = this.demo.campusLocations.findIndex((l) => l.id === record.id);
    if (idx >= 0) this.demo.campusLocations[idx] = record;
    else this.demo.campusLocations.push(record);
    return record;
  }

  // -------------------- REPORTS --------------------
  async listReports({ includeArchived = false } = {}) {
    let items = [];
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('reports').orderBy('createdAt', 'desc').get();
      items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } else {
      items = [...this.demo.reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    if (!includeArchived) {
      items = items.filter((r) => r.status !== 'archived');
    }
    return items;
  }

  async getReportById(reportId) {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('reports').doc(reportId).get();
      return snap.exists ? { id: snap.id, ...snap.data() } : null;
    }
    return this.demo.reports.find((r) => r.id === reportId) || null;
  }

  async getReportPrivate(reportId) {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('reportPrivate').doc(reportId).get();
      return snap.exists ? snap.data() : null;
    }
    return this.demo.reportPrivate[reportId] || null;
  }

  async createReport(reportData, privateData = {}) {
    const id = newId(reportData.type === 'found' ? 'rep_found' : 'rep_lost');
    const timestamp = nowIso();
    const record = {
      id,
      ...reportData,
      status: reportData.status || 'reported',
      isDemo: this.mode === 'demo',
      createdAt: timestamp,
      updatedAt: timestamp
    };

    const privRecord = {
      reportId: id,
      ownerId: reportData.ownerId,
      verificationPrompt: privateData.verificationPrompt || '',
      privateIdentifier: privateData.privateIdentifier || '',
      handoffPreference: privateData.handoffPreference || '',
      updatedAt: timestamp
    };

    if (this.mode === 'firebase') {
      await firestoreDb.collection('reports').doc(id).set(record);
      await firestoreDb.collection('reportPrivate').doc(id).set(privRecord);
    } else {
      this.demo.reports.unshift(record);
      this.demo.reportPrivate[id] = privRecord;
    }

    return record;
  }

  async updateReport(reportId, updates, privateUpdates = null) {
    const updatedAt = nowIso();
    if (this.mode === 'firebase') {
      await firestoreDb.collection('reports').doc(reportId).set({ ...updates, updatedAt }, { merge: true });
      if (privateUpdates && Object.keys(privateUpdates).length > 0) {
        await firestoreDb
          .collection('reportPrivate')
          .doc(reportId)
          .set({ ...privateUpdates, updatedAt }, { merge: true });
      }
      return this.getReportById(reportId);
    }

    const idx = this.demo.reports.findIndex((r) => r.id === reportId);
    if (idx < 0) return null;
    this.demo.reports[idx] = { ...this.demo.reports[idx], ...updates, updatedAt };
    if (privateUpdates && Object.keys(privateUpdates).length > 0) {
      this.demo.reportPrivate[reportId] = {
        ...(this.demo.reportPrivate[reportId] || { reportId, ownerId: this.demo.reports[idx].ownerId }),
        ...privateUpdates,
        updatedAt
      };
    }
    return this.demo.reports[idx];
  }

  async deleteReport(reportId) {
    if (this.mode === 'firebase') {
      await firestoreDb.collection('reports').doc(reportId).delete();
      await firestoreDb.collection('reportPrivate').doc(reportId).delete();
      return true;
    }
    const before = this.demo.reports.length;
    this.demo.reports = this.demo.reports.filter((r) => r.id !== reportId);
    delete this.demo.reportPrivate[reportId];
    this.demo.matchSuggestions = this.demo.matchSuggestions.filter(
      (m) => m.lostReportId !== reportId && m.foundReportId !== reportId
    );
    return this.demo.reports.length < before;
  }

  // -------------------- IMAGES METADATA --------------------
  async recordImage(imageMeta) {
    const id = newId('img');
    const record = { id, ...imageMeta, createdAt: nowIso() };
    if (this.mode === 'firebase') {
      await firestoreDb.collection('images').doc(id).set(record);
      return record;
    }
    this.demo.images.push(record);
    return record;
  }

  // -------------------- MATCH SUGGESTIONS --------------------
  async listMatchesForReport(reportId) {
    if (this.mode === 'firebase') {
      const q1 = await firestoreDb.collection('matchSuggestions').where('lostReportId', '==', reportId).get();
      const q2 = await firestoreDb.collection('matchSuggestions').where('foundReportId', '==', reportId).get();
      return [...q1.docs, ...q2.docs].map((d) => ({ id: d.id, ...d.data() }));
    }
    return this.demo.matchSuggestions
      .filter((m) => m.lostReportId === reportId || m.foundReportId === reportId)
      .sort((a, b) => b.score - a.score);
  }

  async listMatchesForUser(uid) {
    if (this.mode === 'firebase') {
      const q = await firestoreDb
        .collection('matchSuggestions')
        .where('participantIds', 'array-contains', uid)
        .get();
      return q.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.score - a.score);
    }
    return this.demo.matchSuggestions
      .filter((m) => (m.participantIds || []).includes(uid))
      .sort((a, b) => b.score - a.score);
  }

  async listAllMatches() {
    if (this.mode === 'firebase') {
      const q = await firestoreDb.collection('matchSuggestions').get();
      return q.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return [...this.demo.matchSuggestions];
  }

  async upsertMatchSuggestion(match) {
    const key = `${match.lostReportId}__${match.foundReportId}`;
    const record = {
      id: match.id || key,
      ...match,
      updatedAt: nowIso(),
      createdAt: match.createdAt || nowIso()
    };
    if (this.mode === 'firebase') {
      await firestoreDb.collection('matchSuggestions').doc(record.id).set(record, { merge: true });
      return record;
    }
    const idx = this.demo.matchSuggestions.findIndex(
      (m) => m.lostReportId === match.lostReportId && m.foundReportId === match.foundReportId
    );
    if (idx >= 0) {
      this.demo.matchSuggestions[idx] = { ...this.demo.matchSuggestions[idx], ...record };
      return this.demo.matchSuggestions[idx];
    }
    this.demo.matchSuggestions.push(record);
    return record;
  }

  // -------------------- CLAIMS --------------------
  async listClaims() {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('claims').orderBy('createdAt', 'desc').get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return [...this.demo.claims].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getClaimById(claimId) {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('claims').doc(claimId).get();
      return snap.exists ? { id: snap.id, ...snap.data() } : null;
    }
    return this.demo.claims.find((c) => c.id === claimId) || null;
  }

  async createClaim(claimData) {
    const id = newId('claim');
    const timestamp = nowIso();
    const record = {
      id,
      ...claimData,
      status: 'claim_submitted',
      reviewerNote: '',
      reviewedBy: null,
      isDemo: this.mode === 'demo',
      createdAt: timestamp,
      updatedAt: timestamp
    };
    if (this.mode === 'firebase') {
      await firestoreDb.collection('claims').doc(id).set(record);
      return record;
    }
    this.demo.claims.unshift(record);
    return record;
  }

  async updateClaim(claimId, updates) {
    const updatedAt = nowIso();
    if (this.mode === 'firebase') {
      await firestoreDb.collection('claims').doc(claimId).set({ ...updates, updatedAt }, { merge: true });
      return this.getClaimById(claimId);
    }
    const idx = this.demo.claims.findIndex((c) => c.id === claimId);
    if (idx < 0) return null;
    this.demo.claims[idx] = { ...this.demo.claims[idx], ...updates, updatedAt };
    return this.demo.claims[idx];
  }

  // -------------------- RECOVERIES --------------------
  async listRecoveries() {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb.collection('recoveries').orderBy('updatedAt', 'desc').get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return [...this.demo.recoveries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getRecoveryByReportId(reportId) {
    if (this.mode === 'firebase') {
      const q = await firestoreDb.collection('recoveries').where('reportId', '==', reportId).limit(1).get();
      if (q.empty) return null;
      return { id: q.docs[0].id, ...q.docs[0].data() };
    }
    return this.demo.recoveries.find((r) => r.reportId === reportId) || null;
  }

  async upsertRecovery(reportId, { claimId, participantIds, newState, actorName, note, handoffLocation }) {
    const existing = await this.getRecoveryByReportId(reportId);
    const timestamp = nowIso();
    const entry = {
      state: newState,
      timestamp,
      actor: actorName || 'System',
      note: note || `Status updated to ${newState}`
    };

    if (existing) {
      const mergedParticipants = Array.from(
        new Set([...(existing.participantIds || []), ...(participantIds || [])])
      );
      const updated = {
        ...existing,
        claimId: claimId || existing.claimId,
        participantIds: mergedParticipants,
        currentState: newState,
        handoffLocation: handoffLocation || existing.handoffLocation || '',
        history: [...(existing.history || []), entry],
        updatedAt: timestamp
      };
      if (this.mode === 'firebase') {
        await firestoreDb.collection('recoveries').doc(existing.id).set(updated, { merge: true });
      } else {
        const idx = this.demo.recoveries.findIndex((r) => r.id === existing.id);
        this.demo.recoveries[idx] = updated;
      }
      return updated;
    }

    const id = newId('rec');
    const created = {
      id,
      reportId,
      claimId: claimId || null,
      participantIds: participantIds || [],
      currentState: newState,
      handoffLocation: handoffLocation || '',
      history: [entry],
      isDemo: this.mode === 'demo',
      createdAt: timestamp,
      updatedAt: timestamp
    };

    if (this.mode === 'firebase') {
      await firestoreDb.collection('recoveries').doc(id).set(created);
    } else {
      this.demo.recoveries.unshift(created);
    }
    return created;
  }

  // -------------------- NOTIFICATIONS --------------------
  async listNotificationsForUser(uid) {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb
        .collection('notifications')
        .where('userId', '==', uid)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return this.demo.notifications
      .filter((n) => n.userId === uid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createNotification(notif) {
    const id = newId('notif');
    const record = {
      id,
      ...notif,
      read: false,
      isDemo: this.mode === 'demo',
      createdAt: nowIso()
    };
    if (this.mode === 'firebase') {
      await firestoreDb.collection('notifications').doc(id).set(record);
      return record;
    }
    this.demo.notifications.unshift(record);
    return record;
  }

  async markNotificationRead(id, uid) {
    if (this.mode === 'firebase') {
      const ref = firestoreDb.collection('notifications').doc(id);
      const snap = await ref.get();
      if (!snap.exists || snap.data().userId !== uid) return null;
      await ref.update({ read: true });
      return { id, ...snap.data(), read: true };
    }
    const n = this.demo.notifications.find((item) => item.id === id && item.userId === uid);
    if (!n) return null;
    n.read = true;
    return n;
  }

  async markAllNotificationsRead(uid) {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb
        .collection('notifications')
        .where('userId', '==', uid)
        .where('read', '==', false)
        .get();
      const batch = firestoreDb.batch();
      snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
      await batch.commit();
      return snap.size;
    }
    let count = 0;
    this.demo.notifications.forEach((n) => {
      if (n.userId === uid && !n.read) {
        n.read = true;
        count += 1;
      }
    });
    return count;
  }

  // -------------------- AUDIT EVENTS --------------------
  async recordAuditEvent({ actorId, actorName, action, targetType, targetId, summary }) {
    const id = newId('audit');
    const record = {
      id,
      actorId,
      actorName,
      action,
      targetType,
      targetId,
      summary,
      timestamp: nowIso()
    };
    if (this.mode === 'firebase') {
      await firestoreDb.collection('auditEvents').doc(id).set(record);
      return record;
    }
    this.demo.auditEvents.unshift(record);
    return record;
  }

  async listAuditEvents(limit = 50) {
    if (this.mode === 'firebase') {
      const snap = await firestoreDb
        .collection('auditEvents')
        .orderBy('timestamp', 'desc')
        .limit(limit)
        .get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return this.demo.auditEvents.slice(0, limit);
  }
}

export const dataStore = new DataStore();

/**
 * Strips sensitive owner/verification fields from public report payloads.
 * Only reveals verificationPrompt (question) when viewer is signed in,
 * and reveals privateIdentifier ONLY to the report owner or an admin.
 */
export function sanitizeReportForViewer(report, privateDoc, viewer) {
  if (!report) return null;
  const isAdmin = viewer?.role === 'admin';
  const isOwner = viewer?.uid && viewer.uid === report.ownerId;

  const base = {
    id: report.id,
    type: report.type,
    ownerId: report.ownerId,
    ownerName: report.ownerName || 'Campus Student',
    title: report.title,
    category: report.category,
    description: report.description,
    incidentDate: report.incidentDate,
    locationId: report.locationId || '',
    locationText: report.locationText,
    locationDetail: report.locationDetail || '',
    color: report.color || '',
    brand: report.brand || '',
    distinctiveFeatures: report.distinctiveFeatures || '',
    imageUrl: report.imageUrl || '',
    status: report.status,
    aiSuggestedAttributes: report.aiSuggestedAttributes || null,
    isDemo: Boolean(report.isDemo),
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    hasVerificationQuestion: Boolean(privateDoc?.verificationPrompt)
  };

  if (viewer) {
    // Question prompt may be shown to signed-in claimants; expected answer stays hidden!
    base.verificationPrompt = privateDoc?.verificationPrompt || '';
  }

  if (isAdmin || isOwner) {
    base.privateDetails = {
      verificationPrompt: privateDoc?.verificationPrompt || '',
      privateIdentifier: privateDoc?.privateIdentifier || '',
      handoffPreference: privateDoc?.handoffPreference || ''
    };
  }

  return base;
}
