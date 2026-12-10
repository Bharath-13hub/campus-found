export const ITEM_CATEGORIES = [
  'Electronics',
  'IDs & Cards',
  'Keys & Access',
  'Bags & Backpacks',
  'Books & Notes',
  'Clothing & Accessories',
  'Bottles & Gear',
  'Other'
];

export const RECOVERY_STATES = [
  'reported',
  'possible_match',
  'claim_submitted',
  'verification_pending',
  'ready_for_return',
  'recovered',
  'archived'
];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
];

export function cleanString(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

export function isValidIsoDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return false;
  const d = new Date(dateStr);
  return !Number.isNaN(d.getTime());
}

export function validateReportPayload(body, isUpdate = false) {
  const errors = [];
  const data = {};

  if (!isUpdate || body.type !== undefined) {
    if (!['lost', 'found'].includes(body.type)) {
      errors.push('Report type must be either "lost" or "found".');
    } else {
      data.type = body.type;
    }
  }

  if (!isUpdate || body.title !== undefined) {
    const title = cleanString(body.title, 120);
    if (title.length < 3) {
      errors.push('Title must be at least 3 characters.');
    } else {
      data.title = title;
    }
  }

  if (!isUpdate || body.category !== undefined) {
    const category = cleanString(body.category, 60);
    if (!ITEM_CATEGORIES.includes(category)) {
      errors.push(`Category must be one of: ${ITEM_CATEGORIES.join(', ')}.`);
    } else {
      data.category = category;
    }
  }

  if (!isUpdate || body.description !== undefined) {
    const description = cleanString(body.description, 1500);
    if (description.length < 10) {
      errors.push('Description must be at least 10 characters to support accurate matching.');
    } else {
      data.description = description;
    }
  }

  if (!isUpdate || body.incidentDate !== undefined) {
    if (!isValidIsoDate(body.incidentDate)) {
      errors.push('Please provide a valid date (YYYY-MM-DD).');
    } else {
      data.incidentDate = String(body.incidentDate).slice(0, 10);
    }
  }

  if (!isUpdate || body.locationText !== undefined) {
    const locationText = cleanString(body.locationText, 140);
    if (locationText.length < 2) {
      errors.push('Please enter or select a campus location.');
    } else {
      data.locationText = locationText;
    }
  }

  if (body.locationId !== undefined) {
    data.locationId = cleanString(body.locationId, 60);
  }

  if (body.locationDetail !== undefined) {
    data.locationDetail = cleanString(body.locationDetail, 140);
  }

  if (body.color !== undefined) {
    data.color = cleanString(body.color, 50);
  }

  if (body.brand !== undefined) {
    data.brand = cleanString(body.brand, 60);
  }

  if (body.distinctiveFeatures !== undefined) {
    data.distinctiveFeatures = cleanString(body.distinctiveFeatures, 300);
  }

  if (body.imageUrl !== undefined) {
    const url = cleanString(body.imageUrl, 1000);
    if (url && !/^https?:\/\//i.test(url) && !url.startsWith('/uploads/') && !url.startsWith('data:image/')) {
      errors.push('Invalid image URL format.');
    } else {
      data.imageUrl = url;
    }
  }

  if (body.aiSuggestedAttributes !== undefined && typeof body.aiSuggestedAttributes === 'object') {
    data.aiSuggestedAttributes = {
      suggestedByAi: Boolean(body.aiSuggestedAttributes.suggestedByAi),
      userReviewed: Boolean(body.aiSuggestedAttributes.userReviewed),
      itemType: cleanString(body.aiSuggestedAttributes.itemType || '', 60),
      color: cleanString(body.aiSuggestedAttributes.color || '', 50),
      brand: cleanString(body.aiSuggestedAttributes.brand || '', 60),
      features: Array.isArray(body.aiSuggestedAttributes.features)
        ? body.aiSuggestedAttributes.features.slice(0, 8).map((f) => cleanString(String(f), 60))
        : []
    };
  }

  // Private fields (stored separately, stripped from public responses)
  const privateData = {};
  if (body.verificationPrompt !== undefined) {
    privateData.verificationPrompt = cleanString(body.verificationPrompt, 240);
  }
  if (body.privateIdentifier !== undefined) {
    privateData.privateIdentifier = cleanString(body.privateIdentifier, 300);
  }
  if (body.handoffPreference !== undefined) {
    privateData.handoffPreference = cleanString(body.handoffPreference, 200);
  }

  return { errors, data, privateData };
}

export function validateClaimPayload(body) {
  const errors = [];
  const reportId = cleanString(body.reportId, 80);
  const ownershipProof = cleanString(body.ownershipProof, 1200);
  const distinctiveDetail = cleanString(body.distinctiveDetail, 400);
  const preferredContact = cleanString(body.preferredContact, 180);
  const matchedLostReportId = cleanString(body.matchedLostReportId || '', 80);

  if (!reportId) errors.push('Target report ID is required.');
  if (ownershipProof.length < 10) {
    errors.push('Please provide specific ownership details (at least 10 characters) not visible in the public listing.');
  }
  if (!preferredContact || preferredContact.length < 4) {
    errors.push('Please provide a private contact method (e.g., campus email) for verified handoff.');
  }

  return {
    errors,
    data: {
      reportId,
      matchedLostReportId: matchedLostReportId || null,
      ownershipProof,
      distinctiveDetail,
      preferredContact
    }
  };
}
