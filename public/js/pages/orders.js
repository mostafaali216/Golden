import { openInvoice, openFeedbackLink, openComplaintForm, openImport } from "./extras.js";
import { hasPerm, h, icon, api, toast, modal, confirmBox, field, fmtDate, fmtDateTime, fmtNum, statusBadge, waLink, empty, skeleton } from "../ui.js";

const FILTERS = [["all", "الكل"], ["new", "جديد"], ["assigned", "مُسند"], ["opened", "تم الفتح"], ["needs_parts", "قطع غيار"], ["pending_followup", "قيد المتابعة"], ["completed", "تمت"], ["cancelled", "ملغاة"]];
const PRODUCT_TYPES = ["تكييف", "أجهزة منزلية"];
let catalog = null;
const loadCatalog = async () => catalog ||= await api("GET", "/api/catalog");

const SPECIAL = { overdue: "البلاغات المتأخرة", unassigned: "بانتظار التوزيع", today: "مواعيد اليوم", open: "المفتوحة حاليًا" };
export async function orders(root, user, params = {}) {
  const canWrite = hasPerm(user, "orders_manage");
  const state = { status: FILTERS.some(([v]) => v === params.status) ? params.status : "all", search: "", offset: 0, limit: 50, f: SPECIAL[params.f] ? params.f : "", technician: /^\d+$/.test(params.tech || "") ? params.tech : "" };
  const filterNote = h("div", { class: "filter-note", hidden: true });
  const selected = new Set(); let technicians = [];
  const listBox = h("div"), searchIn = h("input", { type: "search", placeholder: "بحث بالاسم أو الهاتف أو السيريال أو رقم الشركة الأم أو البلاغ", "aria-label": "بحث" });
  const bulkTech = h("select", null, h("option", { value: "" }, "اختر فنيًا…")), bulkDate = h("input", { type: "date" });
  const bulkBar = h("div", { class: "bulk-assign", hidden: true });
  function drawBulkBar() {
    bulkBar.hidden = selected.size === 0;
    bulkBar.replaceChildren(h("div", { class: "bulk-count" }, h("b", null, `${selected.size} زيارة محددة`), h("small", null, "يمكن تحديد حتى 100 زيارة")), field("الفني", bulkTech), field("الموعد (اختياري)", bulkDate), h("button", { class: "btn gold", disabled: !selected.size, onClick: async e => {
      if (!bulkTech.value) return toast("اختر الفني الذي ستُوزع عليه الزيارات", "err");
      e.currentTarget.disabled = true;
      try {
        const ids = [...selected], result = await api("POST", "/api/orders/assign-bulk", { orderIds: ids, technicianId: Number(bulkTech.value), ...(bulkDate.value ? { scheduledFor: bulkDate.value } : {}) });
        selected.clear(); bulkDate.value = ""; bulkTech.value = ""; drawBulkBar(); toast(`تم توزيع ${result.assigned} زيارة على ${result.technician}`); load(); window.dispatchEvent(new Event("golden:badges"));
      } catch (error) { toast(error.message, "err"); e.currentTarget.disabled = false; }
    } }, "توزيع المحدد"));
  }
  const chips = h("div", { class: "chips" }, FILTERS.map(([v, l]) => h("button", { class: `chip ${v === state.status ? "on" : ""}`, onClick: e => { state.status = v; state.offset = 0; chips.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c === e.currentTarget)); load(); } }, l)));
  let timer; searchIn.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { state.search = searchIn.value.trim(); state.offset = 0; load(); }, 300); });

  function drawFilterNote() {
    const parts = [];
    if (state.f) parts.push(SPECIAL[state.f]);
    if (state.technician) parts.push(`الفني: ${technicians.find(t => String(t.id) === state.technician)?.displayName || `#${state.technician}`}`);
    filterNote.hidden = !parts.length;
    filterNote.replaceChildren(...(parts.length ? [icon("search", 15), h("span", null, `تصفية نشطة: ${parts.join(" · ")}`), h("button", { class: "btn sm", type: "button", onClick: () => { state.f = ""; state.technician = ""; state.offset = 0; if (location.hash.includes("?")) history.replaceState(null, "", "#/orders"); load(); } }, "إلغاء التصفية")] : []));
  }
  /** تحديد/إلغاء تحديد كل البلاغات القابلة للتوزيع في الصفحة الحالية (حتى 100) */
  function selectAllBox(items) {
    const ids = items.filter(o => !["completed", "cancelled", "pending_followup"].includes(o.status)).map(o => o.id);
    if (!ids.length) return "تحديد";
    return h("input", { type: "checkbox", "aria-label": "تحديد كل بلاغات الصفحة", checked: ids.every(id => selected.has(id)), onChange: e => {
      if (e.currentTarget.checked) { for (const id of ids) { if (selected.size >= 100) { toast("الحد الأقصى 100 زيارة في التوزيع الواحد", "err"); break; } selected.add(id); } } else ids.forEach(id => selected.delete(id));
      drawBulkBar(); load();
    } });
  }

  async function load() {
    listBox.replaceChildren(skeleton());
    try {
      const qs = new URLSearchParams({ status: state.status, limit: state.limit, offset: state.offset, ...(state.search ? { search: state.search } : {}), ...(state.f ? { f: state.f } : {}), ...(state.technician ? { technician: state.technician } : {}) });
      drawFilterNote();
      const { total, items } = await api("GET", `/api/orders?${qs}`);
      if (!items.length) return listBox.replaceChildren(empty("لا توجد بلاغات مطابقة", state.search ? "جرّب كلمة بحث أخرى" : "أضف أول بلاغ من زر «بلاغ جديد»"));
      const rows = items.map(o => {
        const eligible = !["completed", "cancelled", "pending_followup"].includes(o.status);
        const check = canWrite && eligible && h("input", { type: "checkbox", checked: selected.has(o.id), "aria-label": `تحديد بلاغ ${o.orderNumber ?? o.id}`, onClick: e => e.stopPropagation(), onChange: e => {
          if (e.currentTarget.checked && selected.size >= 100) { e.currentTarget.checked = false; return toast("الحد الأقصى 100 زيارة في التوزيع الواحد", "err"); }
          e.currentTarget.checked ? selected.add(o.id) : selected.delete(o.id); drawBulkBar();
        } });
        return h("tr", { tabindex: 0, onClick: () => detail(o.id), onKeydown: e => { if (e.key === "Enter") detail(o.id); } },
        canWrite && h("td", { class: "select-cell", onClick: e => e.stopPropagation() }, check || h("span", { class: "muted" }, "—")),
        h("td", { class: "num" }, `#${o.orderNumber ?? o.id}`),
        h("td", null, h("b", null, o.customerName), h("small", { class: "num" }, [o.phone1, o.phone2].filter(Boolean).join(" · "))),
        h("td", null, h("b", null, o.productType || "غير محدد"), h("small", null, [o.brand, o.model].filter(Boolean).join(" ") || (o.visitType === "installation" ? "تركيب" : "صيانة"))),
        h("td", { class: "cell-trunc" }, o.address || "—"),
        h("td", null, statusBadge(o.status, o.statusLabel)),
        h("td", null, o.technicianName || h("span", { class: "muted" }, "غير موزّع")),
        h("td", null, fmtDate(o.scheduledFor || o.createdAt)));
      });
      const pages = Math.ceil(total / state.limit), cur = Math.floor(state.offset / state.limit) + 1;
      listBox.replaceChildren(h("div", { class: "table-wrap" }, h("table", { class: "tbl" }, h("thead", null, h("tr", null, [...(canWrite ? [selectAllBox(items)] : []), "رقم", "العميل", "الجهاز", "العنوان", "الحالة", "الفني", "الموعد"].map(t => h("th", null, t)))), h("tbody", null, rows))),
        h("div", { class: "pager" }, h("span", null, `${fmtNum(total)} بلاغ`), pages > 1 && h("div", { class: "actions" }, h("button", { class: "btn sm", disabled: cur <= 1, onClick: () => { state.offset -= state.limit; load(); } }, "السابق"), h("span", { style: "align-self:center" }, `${fmtNum(cur)} / ${fmtNum(pages)}`), h("button", { class: "btn sm", disabled: cur >= pages, onClick: () => { state.offset += state.limit; load(); } }, "التالي"))));
    } catch (e) { listBox.replaceChildren(h("div", { class: "card-body" }, h("div", { class: "form-error" }, e.message))); }
  }

  const detail = id => openOrder(id, user, load);

  function newOrder() {
    const f = {}; const inp = (k, a = {}) => (f[k] = h("input", { id: `o-${k}`, ...a }));
    inp("customerName", { placeholder: "الاسم الكامل", autocomplete: "off" }); inp("phone1", { type: "tel", inputmode: "tel", placeholder: "01xxxxxxxxx" }); inp("phone2", { type: "tel", inputmode: "tel" }); inp("email", { type: "email" }); inp("address"); inp("locationUrl", { placeholder: "https://maps.google.com/…" }); inp("serialNumber"); inp("globalVisitNumber", { placeholder: "رقم مسلسل الشركة الأم" }); inp("scheduledFor", { type: "date" }); inp("externalId");
    f.productType = h("select", null, h("option", { value: "" }, "اختر…"), PRODUCT_TYPES.map(t => h("option", { value: t }, t))); f.visitType = h("select", null, h("option", { value: "maintenance" }, "صيانة"), h("option", { value: "installation" }, "تركيب"));
    f.brand = h("select", null, h("option", { value: "" }, "اختر الماركة…")); f.model = h("select", null, h("option", { value: "" }, "اختر الموديل…")); f.notes = h("textarea", { placeholder: "أي تفاصيل تفيد الفني" });
    loadCatalog().then(c => { c.forEach(b => f.brand.append(h("option", { value: b.name }, b.name))); }).catch(() => {});
    f.brand.addEventListener("change", () => { f.model.replaceChildren(h("option", { value: "" }, "اختر الموديل…")); const b = catalog?.find(x => x.name === f.brand.value); b?.models.forEach(x => f.model.append(h("option", { value: x.name }, x.name))); });
    const err = h("div", { class: "form-error", hidden: true }), dupBox = h("div");
    const save = async (confirmDuplicates = false) => {
      err.hidden = true; const body = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])); if (confirmDuplicates) body.confirmDuplicates = true;
      Object.values(f).forEach(el => el.classList.remove("invalid")); if (!body.customerName.trim()) { f.customerName.classList.add("invalid"); err.textContent = "اسم العميل مطلوب"; err.hidden = false; return; }
      btn.disabled = true;
      try {
        const r = await api("POST", "/api/orders", body);
        if (r.needsConfirmation) { dupBox.replaceChildren(h("div", { class: "sect" }, h("h3", null, "يوجد بلاغات مشابهة، راجعها قبل الحفظ"), r.duplicates.map(x => h("div", { class: "dup" }, h("b", null, `#${x.orderNumber ?? x.id} ${x.customerName}`), h("small", null, `${x.statusLabel} · تطابق: ${x.reasons.join(" + ")}`))), h("button", { class: "btn gold", onClick: () => save(true) }, "حفظ كبلاغ جديد رغم ذلك"))); btn.disabled = false; return; }
        toast(`تم إنشاء البلاغ #${r.orderNumber ?? r.id}`); m.close(); load(); window.dispatchEvent(new Event("golden:badges"));
      } catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; }
    };
    const btn = h("button", { class: "btn gold", onClick: () => save() }, "حفظ البلاغ");
    const m = modal({ title: "بلاغ صيانة جديد", subtitle: "إضافة يدوية", wide: true, body: h("div", null, err, h("div", { class: "form-grid" }, field("اسم العميل *", f.customerName), field("الهاتف *", f.phone1), field("هاتف آخر", f.phone2), field("البريد الإلكتروني", f.email), field("نوع المنتج", f.productType), field("نوع الزيارة", f.visitType), field("الماركة", f.brand), field("الموديل", f.model), field("السيريال", f.serialNumber), field("رقم مسلسل الشركة الأم", f.globalVisitNumber, { hint: "بيانات البلاغ؛ لا يكتبها الفني" }), field("الموعد المطلوب", f.scheduledFor), field("العنوان", f.address, { wide: true }), field("رابط الموقع", f.locationUrl, { wide: true }), field("رقم خارجي (اختياري)", f.externalId), field("ملاحظات", f.notes, { wide: true })), dupBox), footer: [h("button", { class: "btn ghost", onClick: () => m.close() }, "إلغاء"), btn] });
    f.customerName.focus();
  }

  root.replaceChildren(h("div", { class: "page" },
    h("div", { class: "page-head" }, h("div", null, h("span", { class: "eyebrow" }, "التشغيل اليومي"), h("h2", null, "البلاغات والتوزيع"), h("p", null, "ابحث، وزّع، وتابع حالة كل بلاغ من مكان واحد.")), canWrite && h("div", { class: "actions" }, h("button", { class: "btn", onClick: () => openImport(load) }, icon("upload", 16), "استيراد ملف"), h("button", { class: "btn gold", onClick: newOrder }, icon("plus"), "بلاغ جديد"))),
    h("section", { class: "card" }, h("div", { class: "toolbar" }, h("div", { class: "search" }, icon("search", 17), searchIn), chips), filterNote, bulkBar, listBox)));
  if (canWrite) api("GET", "/api/accounts").then(list => { technicians = list.filter(a => a.role === "technician" && !a.disabled); bulkTech.replaceChildren(h("option", { value: "" }, "اختر فنيًا…"), technicians.map(t => h("option", { value: t.id }, t.displayName))); drawBulkBar(); }).catch(() => {});
  load();
}

export async function openOrder(id, user, load) {
  const canAssign = hasPerm(user, "orders_manage");
    const m = modal({ title: "تفاصيل البلاغ", subtitle: "جارٍ تحميل رقم البلاغ…", side: true, body: skeleton() });
    try {
      const { order: o, visits, timeline, history } = await api("GET", `/api/orders/${id}`);
      m.box.querySelector(".modal-head .eyebrow").textContent = `#${o.orderNumber ?? o.id}`;
      const kv = (k, v, wide) => h("div", { class: wide ? "wide" : "" }, h("small", null, k), h("b", null, v || "—"));
      const callPrimary = o.phone1 && h("a", { class: "btn sm", href: `tel:${o.phone1}` }, icon("phone", 15), `الأساسي: ${o.phone1}`);
      const callBackup = o.phone2 && h("a", { class: "btn sm", href: `tel:${o.phone2}` }, icon("phone", 15), `الاحتياطي: ${o.phone2}`);
      const wa = waLink(o.phone1, `مرحبًا ${o.customerName}، معك مركز Golden للصيانة بخصوص طلبك رقم ${o.orderNumber ?? o.id}.`);
      const body = h("div", null,
        h("div", { class: "kv" }, kv("رقم البلاغ", o.orderNumber ?? o.id), kv("رقم مسلسل الشركة الأم", o.globalVisitNumber), kv("العميل", o.customerName), kv("الحالة", statusBadge(o.status, o.statusLabel)), kv("البريد", o.email), kv("نوع المنتج", o.productType), kv("نوع الزيارة", o.visitType === "installation" ? "تركيب" : "صيانة"), kv("الجهاز", [o.brand, o.model].filter(Boolean).join(" ")), kv("السيريال", o.serialNumber), kv("الفني", o.technicianName), kv("الموعد", fmtDate(o.scheduledFor)), kv("العنوان", o.address, true), o.notes && kv("ملاحظات", o.notes, true)),
        h("div", { class: "contact" }, callPrimary, callBackup, wa && h("a", { class: "btn sm", href: wa, target: "_blank", rel: "noopener" }, "واتساب"), o.locationUrl && h("a", { class: "btn sm", href: o.locationUrl, target: "_blank", rel: "noopener" }, icon("pin", 15), "الموقع")),
        canAssign && !["completed", "cancelled", "pending_followup"].includes(o.status) && assignBox(o, () => { m.close(); load(); window.dispatchEvent(new Event("golden:badges")); }),
        history.length > 0 && h("div", { class: "sect" }, h("h3", null, "بلاغات مرتبطة (نفس الهاتف أو السيريال)"), history.map(x => h("div", { class: "dup" }, h("b", null, `#${x.orderNumber ?? x.id} ${x.customerName}`), h("small", null, `${x.statusLabel} · ${x.reasons.join(" + ")} · ${fmtDate(x.createdAt)}`)))),
        h("div", { class: "sect" }, h("h3", null, `سجل الزيارات (${fmtNum(visits.length)})`), visits.length ? visits.map(v => visitCard(v, user, o.id, o.orderNumber)) : h("p", { class: "muted" }, "لا توجد زيارات مسجلة بعد.")),
    h("div", { class: "sect" }, h("h3", null, "سجل الحركة"), h("div", { class: "timeline" }, timeline.map(t => h("div", { class: "tl" }, h("span", null, EVENT_LABELS[t.type] || t.type, t.actor ? ` · ${t.actor}` : ""), t.details && h("small", null, t.details), h("small", null, fmtDateTime(t.created_at)))))),
        user.role === "admin" && h("div", { class: "sect" }, h("button", { class: "btn danger sm", onClick: async () => { if (await confirmBox(`سيتم حذف البلاغ #${o.orderNumber ?? id} وكل زياراته نهائيًا.`, { okText: "حذف نهائي", danger: true })) { await api("DELETE", `/api/orders/${id}`); toast("تم حذف البلاغ"); m.close(); load(); } } }, "حذف البلاغ")));
      m.body.replaceChildren(body);
    } catch (e) { m.body.replaceChildren(h("div", { class: "form-error" }, e.message)); }
  }

function assignBox(o, done) {
    const sel = h("select", { "aria-label": "اختر الفني" }, h("option", { value: "" }, "اختر فنيًا…")), date = h("input", { type: "date", value: o.scheduledFor || "" });
    const box = h("div", { class: "sect" }, h("h3", null, o.assignedTo ? "إعادة التوزيع" : "توزيع على فني"), h("div", { class: "form-grid" }, field("الفني", sel), field("الموعد", date)), h("div", { style: "margin-top:12px" }, h("button", { class: "btn gold", onClick: async e => { if (!sel.value) return toast("اختر الفني أولاً", "err"); e.currentTarget.disabled = true; try { await api("POST", `/api/orders/${o.id}/assign`, { technicianId: Number(sel.value), scheduledFor: date.value || null }); toast("تم توزيع البلاغ"); done(); } catch (x) { toast(x.message, "err"); e.currentTarget.disabled = false; } } }, "تأكيد التوزيع")));
    api("GET", "/api/accounts").then(list => list.filter(a => a.role === "technician" && !a.disabled).forEach(a => sel.append(h("option", { value: a.id, selected: a.id === o.assignedTo }, a.displayName)))).catch(() => {});
    return box;
  }


const EVENT_LABELS = { order_created: "إنشاء البلاغ", assigned: "توزيع على فني", technician_opened: "الفني فتح البلاغ واستلمه", technician_submitted: "إغلاق الزيارة من الفني", parts_visit_resumed: "استكمال زيارة قطع الغيار", followup_approved: "اعتماد المتابعة", followup_cancelled: "إلغاء من المتابعة", followup_returned: "إعادة للفني", visit_reopened: "إعادة فتح الزيارة" };
function visitCard(v, user, orderId, orderNumber = orderId) {
  const closed = ["completed", "pending_followup", "not_completed", "cancelled", "reopened"].includes(v.status), canFeedback = hasPerm(user, "followup"), canComplain = hasPerm(user, "complaint_create");
  return h("div", { class: "visit" }, h("div", { class: "visit-top" }, h("span", null, statusBadge(v.status, v.statusLabel), v.isRepeat && h("span", { class: "badge red", style: "margin-inline-start:6px" }, "زيارة مكررة")), h("small", { class: "muted" }, `${v.technicianName} · ${fmtDateTime(v.submittedAt)}`)),
    h("p", null, v.report || v.postponeReason || "بدون تقرير"), v.globalVisitNumber && h("small",{class:"muted"},`رقم مسلسل الزيارة العام: ${v.globalVisitNumber}`),v.customerSignatureAbsent && h("small",{class:"muted",style:"display:block"},`لم يوقّع العميل: ${v.customerSignatureReason||"—"}`),v.parts.length > 0 && h("small", { class: "muted" }, "القطع: " + v.parts.map(p => `${p.itemName} ×${p.qty}`).join("، ")),
    v.files.length > 0 && h("div", { class: "files" }, v.files.map(f => h("a", { href: f.url, target: "_blank", rel: "noopener", title: f.name }, f.mime.startsWith("image/") ? h("img", { src: f.url, alt: f.name, loading: "lazy" }) : h("div", { class: "vid" }, "فيديو")))),
    closed && h("div", { class: "actions", style: "margin-top:8px" }, h("button", { class: "btn sm", onClick: () => openInvoice(v.id) }, "الفاتورة"), canFeedback && ["completed", "pending_followup"].includes(v.status) && h("button", { class: "btn sm", onClick: () => openFeedbackLink(v.id) }, "رابط تقييم العميل"), canComplain && !["reopened"].includes(v.status) && h("button", { class: "btn sm", onClick: () => openComplaintForm(orderId, undefined, orderNumber, v.id) }, "تسجيل شكوى")),
    v.comments.map(c => h("div", { class: "comment" }, c.body, h("small", null, `${c.author} · ${fmtDateTime(c.created_at)}`))));
}
