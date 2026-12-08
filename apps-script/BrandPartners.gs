// =========================================================================
// BRAND PARTNER APPLICATIONS
// Brands apply at sluggercoin.com/brands/apply. Each application is saved to the
// BrandPartners tab as Pending and the site owner gets an email. The owner approves,
// rejects, or takes down brands on /admin. Only Live brands appear on Brand Deals.
//
// Privacy: contact name, email, role, Instagram and notes never leave the script except
// to admins on /admin. Discount codes only go to approved members, one brand at a time.
// Intro recipients come from this tab (approved by the owner), never from the browser.
//
// Setup (site owner), in the Leaderboard API project:
// 1. Add this file as BrandPartners.gs.
// 2. In doPost, next to the isPromoTokenAction_ line (before the wallet checks), add:
//      if (isBrandPublicAction_(action)) return handleBrandPublicAction_(postData);
// 3. In doPost, next to the isGiveawayAction_ line (after verifiedWallet is set), add:
//      if (isBrandWalletAction_(action)) return handleBrandWalletAction_(postData, verifiedWallet);
// 4. In requestIntro, where the brand's recipient is looked up in the fixed list, fall back to
//    findLiveBrandIntro_(brandName) when the brand isn't in that list. It returns
//    { email: "...", name: "..." } or null. Keep the fixed list first.
// 5. Deploy a new version of the active deployment (AKfycbwe5YJx...).
// Uses isPromoAdmin_ / promoEscape_ (PromoRequests.gs), findGiveawayPlayer_ (ThanksgivingGiveaway.gs),
// jsonOut_, SPREADSHEET_ID and ADMIN_ALERT_EMAIL.
// =========================================================================
var BRAND_SHEET = "BrandPartners";
var BRAND_SITE_URL = "https://sluggercoin.com";
var BRAND_HEADERS = ["ID", "Submitted At", "Status", "Reviewed At", "Brand Name", "Website", "Category", "Tagline", "Description",
  "Offers", "Coupon Code", "Coupon Label", "Program Link", "Direct Intro", "Contact Name", "Contact Role", "Contact Email", "Instagram", "Notes"];
// Keep in step with BRAND_CATEGORIES in src/lib/brandPartners.ts.
var BRAND_CATEGORIES = ["Technology", "Hitting", "Equipment", "Eyewear & Vision", "Clothing & Apparel", "Footwear", "Nutrition", "Player Services"];
var BRAND_MAX_PENDING = 50;
var BRAND_REPEAT_DAYS = 7;

function isBrandPublicAction_(action) {
  return action === "submitBrandApplication" || action === "listLiveBrands";
}

function isBrandWalletAction_(action) {
  return action === "getBrandCode" || action === "listBrandApplications" || action === "reviewBrandApplication";
}

// Called by the site's server routes with the shared secret. No wallet.
function handleBrandPublicAction_(postData) {
  var secret = PropertiesService.getScriptProperties().getProperty("API_SECRET");
  if (!secret || postData.secret !== secret) return jsonOut_({ status: "error", message: "Not authorized." });

  if (postData.action === "listLiveBrands") return jsonOut_({ status: "success", brands: listLiveBrands_() });

  var app = cleanBrandApplication_(postData.application || {});
  if (app.error) return jsonOut_({ status: "error", message: app.error });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getBrandSheet_();
    var rows = sheet.getDataRange().getValues();
    var col = brandColumns_(rows[0]);
    var pending = 0;
    var repeatAfter = Date.now() - BRAND_REPEAT_DAYS * 24 * 60 * 60 * 1000;
    var site = brandHost_(app.website);
    for (var i = 1; i < rows.length; i++) {
      var status = String(rows[i][col.status] || "");
      if (status === "Pending") pending++;
      var recent = new Date(rows[i][col.submittedAt]).getTime() > repeatAfter;
      var same = String(rows[i][col.contactEmail] || "").toLowerCase() === app.contactEmail || brandHost_(rows[i][col.website]) === site;
      if (same && (status === "Pending" || status === "Live" || recent)) {
        return jsonOut_({ status: "error", message: status === "Live" ? "This brand is already live. Email jordan@diamondcollective.net to make changes." : "We already have an application for this brand. Jordan will reply soon." });
      }
    }
    if (pending >= BRAND_MAX_PENDING) return jsonOut_({ status: "error", message: "We're not taking new applications right now. Email jordan@diamondcollective.net." });

    var id = "b" + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
    sheet.appendRow([id, new Date(), "Pending", "", app.brandName, app.website, app.category, app.tagline, app.description,
      app.offers.join(", "), app.couponCode, app.couponLabel, app.programLink, app.offers.indexOf("intro") !== -1,
      app.contactName, app.contactRole, app.contactEmail, app.instagram, app.notes]);
  } finally {
    lock.releaseLock();
  }

  // The alert goes only to the owner. Applicants get no email from this form, so it can't be used to send mail to strangers.
  try { sendBrandAlert_(app); } catch (alertError) {}
  return jsonOut_({ status: "success" });
}

function handleBrandWalletAction_(postData, verifiedWallet) {
  var wallet = String(verifiedWallet || "").toLowerCase().trim();
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) return jsonOut_({ status: "error", message: "Sign in again to continue." });

  // Members: one brand's discount code at a time, only for approved players.
  if (postData.action === "getBrandCode") {
    var player = findGiveawayPlayer_(wallet);
    if (!player) return jsonOut_({ status: "error", code: "NO_PROFILE", message: "Save your Locker profile to see member codes." });
    if (!player.approved) return jsonOut_({ status: "error", code: "NOT_APPROVED", message: "Member codes show once your profile is verified." });
    var brand = findBrand_(String(postData.brandId || ""));
    if (!brand || brand.status !== "Live" || !brand.couponCode) return jsonOut_({ status: "error", message: "This code isn't available." });
    return jsonOut_({ status: "success", code: brand.couponCode });
  }

  if (!isPromoAdmin_(wallet)) return jsonOut_({ status: "error", code: "NOT_ADMIN", message: "This account isn't an admin." });

  if (postData.action === "listBrandApplications") return jsonOut_({ status: "success", brands: listBrandApplications_() });

  var decisions = { approve: "Live", reject: "Rejected", remove: "Removed" };
  var newStatus = decisions[postData.decision];
  if (!newStatus) return jsonOut_({ status: "error", message: "Invalid request." });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  var target;
  try {
    target = findBrand_(String(postData.brandId || ""));
    if (!target) return jsonOut_({ status: "error", message: "Brand not found." });
    if (target.status === newStatus) return jsonOut_({ status: "success", brands: listBrandApplications_() });
    if (newStatus === "Live" && liveBrandNameTaken_(target.name, target.id)) return jsonOut_({ status: "error", message: "Another live brand already uses this name." });
    target.sheet.getRange(target.rowNumber, target.col.status + 1, 1, 2).setValues([[newStatus, new Date()]]);
  } finally {
    lock.releaseLock();
  }

  // Tell the brand only the first time it goes live.
  var notice = "";
  if (newStatus === "Live" && target.status === "Pending") {
    try { sendBrandLiveEmail_(target); notice = "Approval email sent to " + target.contactEmail + "."; }
    catch (mailError) { notice = "Live, but the approval email didn't send."; }
  }
  return jsonOut_({ status: "success", brands: listBrandApplications_(), notice: notice });
}

// Returns the intro recipient for a Live brand that offers direct intros, or null.
function findLiveBrandIntro_(brandName) {
  var name = String(brandName || "").trim().toLowerCase();
  if (!name) return null;
  var rows = getBrandSheet_().getDataRange().getValues();
  var col = brandColumns_(rows[0]);
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][col.status]) !== "Live" || rows[i][col.directIntro] !== true) continue;
    if (String(rows[i][col.brandName] || "").trim().toLowerCase() !== name) continue;
    var email = String(rows[i][col.contactEmail] || "").trim();
    if (!email) return null;
    return { email: email, name: String(rows[i][col.contactName] || "") + " (" + String(rows[i][col.brandName]) + ")" };
  }
  return null;
}

function listLiveBrands_() {
  var rows = getBrandSheet_().getDataRange().getValues();
  var col = brandColumns_(rows[0]);
  var brands = [];
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][col.status]) !== "Live") continue;
    // Public fields only. Never add contact details or the code itself.
    brands.push({
      id: String(rows[i][col.id]),
      name: String(rows[i][col.brandName]),
      category: String(rows[i][col.category]),
      tagline: String(rows[i][col.tagline]),
      description: String(rows[i][col.description]),
      website: String(rows[i][col.website]),
      programLink: String(rows[i][col.programLink] || ""),
      hasCode: Boolean(rows[i][col.couponCode]),
      couponLabel: String(rows[i][col.couponLabel] || ""),
      directIntro: rows[i][col.directIntro] === true
    });
  }
  return brands;
}

function listBrandApplications_() {
  var rows = getBrandSheet_().getDataRange().getValues();
  var col = brandColumns_(rows[0]);
  var brands = [];
  for (var i = rows.length - 1; i >= 1; i--) {
    var row = rows[i];
    brands.push({
      id: String(row[col.id]),
      submittedAt: brandIso_(row[col.submittedAt]),
      status: String(row[col.status]),
      reviewedAt: brandIso_(row[col.reviewedAt]),
      name: String(row[col.brandName]),
      website: String(row[col.website]),
      category: String(row[col.category]),
      tagline: String(row[col.tagline]),
      description: String(row[col.description]),
      couponCode: String(row[col.couponCode] || ""),
      couponLabel: String(row[col.couponLabel] || ""),
      programLink: String(row[col.programLink] || ""),
      directIntro: row[col.directIntro] === true,
      contactName: String(row[col.contactName] || ""),
      contactRole: String(row[col.contactRole] || ""),
      contactEmail: String(row[col.contactEmail] || ""),
      instagram: String(row[col.instagram] || ""),
      notes: String(row[col.notes] || "")
    });
  }
  return brands;
}

function findBrand_(id) {
  if (!/^b[0-9a-f]{10}$/.test(id)) return null;
  var sheet = getBrandSheet_();
  var rows = sheet.getDataRange().getValues();
  var col = brandColumns_(rows[0]);
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][col.id]) !== id) continue;
    return {
      sheet: sheet, rowNumber: i + 1, col: col, id: id,
      status: String(rows[i][col.status]),
      name: String(rows[i][col.brandName]),
      couponCode: String(rows[i][col.couponCode] || ""),
      contactName: String(rows[i][col.contactName] || ""),
      contactEmail: String(rows[i][col.contactEmail] || "")
    };
  }
  return null;
}

function liveBrandNameTaken_(name, exceptId) {
  var rows = getBrandSheet_().getDataRange().getValues();
  var col = brandColumns_(rows[0]);
  var wanted = String(name).trim().toLowerCase();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][col.id]) === exceptId || String(rows[i][col.status]) !== "Live") continue;
    if (String(rows[i][col.brandName]).trim().toLowerCase() === wanted) return true;
  }
  return false;
}

// Checks again here, since the script can be called without the site.
function cleanBrandApplication_(input) {
  var text = function(value, max) { return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : ""; };
  var web = function(value) { var v = text(value, 300); return /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v) ? v : ""; };
  var offers = (Array.isArray(input.offers) ? input.offers : []).filter(function(o) { return o === "code" || o === "program" || o === "intro"; });
  var app = {
    brandName: text(input.brandName, 60),
    website: web(input.website),
    category: text(input.category, 40),
    tagline: text(input.tagline, 70),
    description: text(input.description, 240),
    offers: offers.filter(function(o, i) { return offers.indexOf(o) === i; }),
    couponCode: text(input.couponCode, 30),
    couponLabel: text(input.couponLabel, 30),
    programLink: web(input.programLink),
    contactName: text(input.contactName, 80),
    contactRole: text(input.contactRole, 60),
    contactEmail: text(input.contactEmail, 120).toLowerCase(),
    instagram: text(input.instagram, 60).replace(/^@/, ""),
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 600) : ""
  };
  if (app.brandName.length < 2 || !app.website || BRAND_CATEGORIES.indexOf(app.category) === -1 || app.tagline.length < 5 || app.description.length < 10) app.error = "Some brand details are missing.";
  else if (!app.offers.length) app.error = "Pick at least one thing members can get.";
  else if (app.offers.indexOf("code") !== -1 && (!/^[A-Za-z0-9_-]{3,30}$/.test(app.couponCode) || app.couponLabel.length < 3)) app.error = "Check the discount code.";
  else if (app.offers.indexOf("program") !== -1 && !app.programLink) app.error = "Check the program link.";
  else if (app.contactName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(app.contactEmail)) app.error = "Check your name and email.";
  else if (input.confirmAuthorized !== true || input.confirmPlayerRules !== true) app.error = "Confirm both boxes to apply.";
  if (app.offers.indexOf("code") === -1) { app.couponCode = ""; app.couponLabel = ""; }
  if (app.offers.indexOf("program") === -1) app.programLink = "";
  // A leading = + - or @ would make the Sheet treat the value as a formula.
  ["brandName", "tagline", "description", "couponLabel", "contactName", "contactRole", "instagram", "notes"].forEach(function(key) {
    if (/^[=+\-@]/.test(app[key])) app[key] = "'" + app[key];
  });
  return app;
}

function sendBrandAlert_(app) {
  var offerNames = { code: "Discount code", program: "Program link", intro: "Direct intros" };
  var lines = [
    ["Brand", app.brandName], ["Website", app.website], ["Category", app.category], ["Line", app.tagline],
    ["Players get", app.description], ["Offers", app.offers.map(function(o) { return offerNames[o]; }).join(", ")],
    ["Contact", app.contactName + (app.contactRole ? ", " + app.contactRole : "") + " · " + app.contactEmail],
    ["Instagram", app.instagram ? "@" + app.instagram : "None"]
  ];
  var html = '<p>A brand applied to be a partner. Review it on <a href="' + BRAND_SITE_URL + '/admin">/admin</a>.</p><table cellpadding="4">' +
    lines.map(function(line) { return "<tr><td><b>" + line[0] + "</b></td><td>" + promoEscape_(line[1]) + "</td></tr>"; }).join("") +
    "</table>" + (app.notes ? "<p><b>Notes</b><br>" + promoEscape_(app.notes) + "</p>" : "") +
    '<p><a href="https://www.google.com/search?q=' + encodeURIComponent(app.brandName + " " + brandHost_(app.website)) + '">Search the brand</a></p>';
  GmailApp.sendEmail(ADMIN_ALERT_EMAIL, "New brand application: " + app.brandName, "Review it at " + BRAND_SITE_URL + "/admin", { htmlBody: html });
}

function sendBrandLiveEmail_(brand) {
  if (!brand.contactEmail) return;
  var first = String(brand.contactName || "").split(" ")[0] || "there";
  var body = "Hi " + first + ",\n\n" + brand.name + " is now live on Brand Deals at The Diamond Collective: " + BRAND_SITE_URL +
    "\n\nCollege players can find your offer there. Reply to this email if anything needs to change.\n\nJordan\nThe Diamond Collective";
  GmailApp.sendEmail(brand.contactEmail, brand.name + " is live on The Diamond Collective", body, { replyTo: "jordan@diamondcollective.net", name: "The Diamond Collective" });
}

function getBrandSheet_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheet = ss.getSheetByName(BRAND_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(BRAND_SHEET);
    sheet.appendRow(BRAND_HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function brandColumns_(headers) {
  var at = function(name) { return headers.indexOf(name); };
  return {
    id: at("ID"), submittedAt: at("Submitted At"), status: at("Status"), reviewedAt: at("Reviewed At"),
    brandName: at("Brand Name"), website: at("Website"), category: at("Category"), tagline: at("Tagline"),
    description: at("Description"), couponCode: at("Coupon Code"), couponLabel: at("Coupon Label"),
    programLink: at("Program Link"), directIntro: at("Direct Intro"), contactName: at("Contact Name"),
    contactRole: at("Contact Role"), contactEmail: at("Contact Email"), instagram: at("Instagram"), notes: at("Notes")
  };
}

function brandHost_(value) {
  var match = String(value || "").toLowerCase().match(/^https?:\/\/(?:www\.)?([^\/?#]+)/);
  return match ? match[1] : "";
}

function brandIso_(value) {
  return value ? new Date(value).toISOString() : "";
}
