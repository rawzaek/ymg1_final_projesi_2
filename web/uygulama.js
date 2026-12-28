"use strict";
const $ = (id) => document.getElementById(id);
const sayi = (n, basamak) => n.toLocaleString("tr-TR", { minimumFractionDigits: basamak, maximumFractionDigits: basamak });

// Kullanıcının yazdığı metin sayfaya hep textContent ile eklenir, HTML olarak çalışmaz.
function eleman(etiket, metin = "", sinif = "") {
  const e = document.createElement(etiket);
  e.textContent = metin;
  if (sinif) e.className = sinif;
  return e;
}

async function api(yol, secenek = {}) {
  const yanit = await fetch("/api/" + yol, secenek);
  if (!yanit.ok) throw new Error("Sunucu yanıtı: " + yanit.status);
  return yanit.json();
}
const gonder = (yol, sorgu) => api(yol, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sorgu }),
});

// ---------- Ekranlar arası geçiş ----------
const EKRANLAR = ["girdi", "sonuc", "modeller", "gecmis"];
function ekranGoster() {
  const ad = EKRANLAR.includes(location.hash.slice(1)) ? location.hash.slice(1) : "girdi";
  for (const e of EKRANLAR) $("ekran-" + e).hidden = e !== ad;
  for (const a of document.querySelectorAll("nav a")) {
    if (a.hash === "#" + ad) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  scrollTo(0, 0);
  if (ad === "modeller") modelleriYukle();
  if (ad === "gecmis") gecmisiYukle();
}
addEventListener("hashchange", ekranGoster);

// ---------- 4.1 Girdi: yazarken hızlı kontrol ----------
const DURUMLAR = {
  bos: ["", "Yazmaya başla, hızlı kontrol burada görünecek."],
  temiz: ["✓", "Bilinen bir saldırı kalıbı görünmüyor."],
  supheli: ["⚠", "Şüpheli işaretler var: "],
  tehlikeli: ["🚨", "Saldırı kalıbı bulundu: "],
  hata: ["", "Hızlı kontrol yapılamadı. Sunucunun çalıştığından emin ol."],
};
let zamanlayici, istekNo = 0;

function durumGoster(durum, bulgular = []) {
  const kutu = $("kutu"), onceki = kutu.dataset.durum;
  kutu.dataset.durum = durum;
  $("durum-ikon").textContent = DURUMLAR[durum][0];
  $("durum-yazi").textContent = DURUMLAR[durum][1] + bulgular.join(", ");
  if (durum === "tehlikeli" && onceki !== "tehlikeli") {
    kutu.classList.remove("titre");
    void kutu.offsetWidth;          // animasyonu baştan başlatır
    kutu.classList.add("titre");
  }
}

function hizliKontrol() {
  clearTimeout(zamanlayici);
  const no = ++istekNo, sorgu = $("sorgu").value;
  $("form-hata").textContent = "";
  if (!sorgu.trim()) return durumGoster("bos");
  zamanlayici = setTimeout(async () => {       // yazma 250 ms durunca sorar
    try {
      const s = await gonder("hizli-kontrol", sorgu);
      if (no === istekNo) durumGoster(s.durum, s.bulgular);
    } catch {
      if (no === istekNo) durumGoster("hata");
    }
  }, 250);
}
$("sorgu").addEventListener("input", hizliKontrol);

for (const o of ["Ahmet Yılmaz", "SELECT * FROM users WHERE id = 5", "' OR '1'='1", "1; DROP TABLE users",
                 "1 UNION SELECT username, password FROM users", "1' AND SLEEP(5)-- -"]) {
  const d = eleman("button", o);
  d.type = "button";
  d.onclick = () => { $("sorgu").value = o; hizliKontrol(); $("sorgu").focus(); };
  $("ornekler").append(d);
}

$("form").addEventListener("submit", async (olay) => {
  olay.preventDefault();
  const sorgu = $("sorgu").value;
  if (!sorgu.trim()) { $("form-hata").textContent = "Önce bir sorgu yaz."; return; }
  const dugme = $("analiz-dugme");
  dugme.disabled = true;
  try {
    sonucuGoster(await gonder("analiz", sorgu));
    location.hash = "sonuc";
  } catch {
    $("form-hata").textContent = "Analiz yapılamadı. Sunucunun çalıştığından emin ol.";
  }
  dugme.disabled = false;
});

// ---------- 4.2 Sonuç ----------
function isaretle(hedef, metin, parcalar) {
  // Şüpheli parçaları sorgunun içinde renklendirir
  const kucuk = metin.toLowerCase(), boya = new Array(metin.length).fill(false);
  for (const p of parcalar) {
    for (let i = kucuk.indexOf(p); i >= 0; i = kucuk.indexOf(p, i + p.length)) boya.fill(true, i, i + p.length);
  }
  hedef.replaceChildren();
  for (let i = 0; i < metin.length;) {
    let j = i;
    while (j < metin.length && boya[j] === boya[i]) j++;
    hedef.append(boya[i] ? eleman("mark", metin.slice(i, j)) : metin.slice(i, j));
    i = j;
  }
}

function sonucuGoster(s) {
  $("sonuc-bos").hidden = true;
  $("sonuc-dolu").hidden = false;
  $("karar").classList.toggle("saldiri", s.saldiri);
  $("karar-baslik").textContent = s.saldiri ? "Saldırı tespit edildi" : "Saldırı bulunmadı";
  $("karar-alt").textContent = s.saldiri
    ? "Bu girdi SQL Injection içeriyor gibi görünüyor."
    : "Bu girdi normal görünüyor. Sistem her saldırıyı yakalayamayabilir.";
  $("olcek-isaret").style.left = s.risk * 100 + "%";
  $("o-guven").textContent = "%" + sayi(s.guven, 1);
  $("o-seviye").textContent = s.seviye;
  $("o-risk").textContent = sayi(s.risk, 2);
  $("o-model").textContent = sayi(s.model_olasiligi, 2);
  $("o-kaynak").textContent = s.karar_kaynagi;
  isaretle($("s-sorgu"), s.sorgu, s.supheli_unsurlar.map((u) => u.parca));

  const liste = $("unsurlar");
  liste.replaceChildren();
  for (const u of s.supheli_unsurlar) {
    const li = eleman("li");
    li.append(eleman("span", u.ad, u.guclu ? "guclu" : ""), " ", eleman("code", u.parca), eleman("p", u.aciklama));
    liste.append(li);
  }
  if (!s.supheli_unsurlar.length) liste.append(eleman("li", "Şüpheli unsur bulunmadı."));

  $("etkili-alan").hidden = !s.etkili_parcalar.length;
  $("etkili").replaceChildren(...s.etkili_parcalar.map((p) => eleman("code", p.replaceAll(" ", "␣"))));
}

// ---------- 4.3 Modeller ----------
let modellerHazir = false;
async function modelleriYukle() {
  if (modellerHazir) return;
  let v;
  try { v = await api("metrikler"); }
  catch { $("model-alt").textContent = "Metrikler alınamadı. Sunucunun çalıştığından emin ol."; return; }
  modellerHazir = true;
  const m = v.modeller, iyi = m.find((x) => x.Model === v.en_iyi_model), ikinci = m.find((x) => x !== iyi);
  $("model-alt").textContent = `${sayi(v.egitim_sayisi, 0)} sorguyla eğitildi, ${sayi(v.test_sayisi, 0)} sorguyla test edildi.`;
  $("secilen-ad").textContent = "En iyi model: " + iyi.Model;
  $("secilen-neden").textContent =
    `Çapraz doğrulamada en yüksek F1 puanını aldığı için seçildi: ${sayi(iyi["CV F1"], 4)}. ` +
    `İkinci sıradaki ${ikinci.Model} ${sayi(ikinci["CV F1"], 4)} aldı, yani fark küçük. ` +
    `Testte ${iyi["Yanlış alarm"]} yanlış alarm verdi ve ${iyi["Kaçan saldırı"]} saldırı kaçırdı.`;

  const enCok = Math.max(...m.flatMap((x) => [x["Yanlış alarm"], x["Kaçan saldırı"]]));
  const iz = (oran, sinif, yazi) => {
    const d = eleman("div", "", "iz"), i = eleman("i", "", sinif);
    i.style.width = `calc((100% - 70px) * ${oran})`;
    d.append(i, eleman("span", yazi));
    return d;
  };
  for (const x of m) {
    const s = x === iyi ? "cubuk en-iyi" : "cubuk";
    const f = eleman("div", "", s);
    f.append(eleman("span", x.Model), iz(x.F1, "f1", sayi(x.F1, 4)));
    $("grafik-f1").append(f);
    const h = eleman("div", "", s), cift = eleman("div", "", "cift");
    cift.append(iz(x["Yanlış alarm"] / enCok, "alarm", x["Yanlış alarm"]), iz(x["Kaçan saldırı"] / enCok, "kacan", x["Kaçan saldırı"]));
    h.append(eleman("span", x.Model), cift);
    $("grafik-hata").append(h);
  }
  const SUTUN = ["CV F1", "Doğruluk", "Kesinlik", "Duyarlılık", "F1", "ROC AUC", "Yanlış alarm", "Kaçan saldırı"];
  tabloYaz($("model-tablo"), ["Model", ...SUTUN], m.map((x) => ({
    sinif: x === iyi ? "en-iyi" : "",
    hucreler: [eleman("td", x.Model), ...SUTUN.map((k) => eleman("td", sayi(x[k], k.includes("al") ? 0 : 4), "sayi"))],
  })), 1);
}

function tabloYaz(tablo, basliklar, satirlar, sayiBaslangic) {
  const bas = eleman("tr");
  basliklar.forEach((b, i) => bas.append(eleman("th", b, i >= sayiBaslangic ? "sayi" : "")));
  const thead = eleman("thead"), tbody = eleman("tbody");
  thead.append(bas);
  for (const s of satirlar) {
    const tr = eleman("tr", "", s.sinif);
    tr.append(...s.hucreler);
    tbody.append(tr);
  }
  tablo.replaceChildren(thead, tbody);
}

// ---------- 4.4 Geçmiş ----------
let kayitlar = [];
async function gecmisiYukle() {
  try { kayitlar = await api("gecmis"); gecmisiCiz(); }
  catch { $("gecmis-sayi").textContent = "Geçmiş alınamadı. Sunucunun çalıştığından emin ol."; }
}
function gecmisiCiz() {
  const aranan = $("ara").value.trim().toLocaleLowerCase("tr"), tur = $("suzgec").value;
  const uygun = kayitlar.filter((k) =>
    k.sorgu.toLocaleLowerCase("tr").includes(aranan) && (tur === "tumu" || k.saldiri === (tur === "saldiri")));
  $("temizle").disabled = !kayitlar.length;
  $("gecmis-sayi").textContent = !kayitlar.length ? "Henüz kayıt yok. Analiz ettiğin sorgular burada listelenir."
    : !uygun.length ? "Aramana uyan kayıt yok." : `${kayitlar.length} kayıttan ${uygun.length} tanesi gösteriliyor.`;
  if (!uygun.length) return $("gecmis-tablo").replaceChildren();
  tabloYaz($("gecmis-tablo"), ["Tarih", "Sorgu", "Sonuç", "Seviye", "Güven"], uygun.map((k) => {
    const sonuc = eleman("td");
    sonuc.append(eleman("span", k.saldiri ? "Saldırı" : "Normal", "rozet " + (k.saldiri ? "s" : "n")));
    return { sinif: "", hucreler: [eleman("td", k.tarih), eleman("td", k.sorgu), sonuc, eleman("td", k.seviye), eleman("td", "%" + sayi(k.guven, 1), "sayi")] };
  }), 4);
}
$("ara").addEventListener("input", gecmisiCiz);
$("suzgec").addEventListener("change", gecmisiCiz);
$("temizle").onclick = () => { $("onay").returnValue = ""; $("onay").showModal(); };
$("onay").addEventListener("close", async () => {
  if ($("onay").returnValue !== "sil") return;
  try { await api("gecmis", { method: "DELETE" }); await gecmisiYukle(); }
  catch { $("gecmis-sayi").textContent = "Geçmiş silinemedi. Tekrar dene."; }
});

durumGoster("bos");
ekranGoster();
