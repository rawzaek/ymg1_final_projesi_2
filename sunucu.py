"""SQL Injection tespit servisi (FastAPI). Çalıştırma: python -m uvicorn sunucu:app"""
import json
import re
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from kurallar import kurallari_uygula
from ortak import normalize

KLASOR = Path(__file__).parent
VERITABANI = KLASOR / "gecmis.db"
METRIKLER = json.loads((KLASOR / "modeller" / "metrikler.json").read_text(encoding="utf-8"))
MODEL = joblib.load(KLASOR / "modeller" / "en_iyi_model.joblib")
ESIK = METRIKLER["esik"]   # 0.50

# Risk puanı aralıkları: alt sınır dahil, üst sınır hariç
SEVIYELER = [(0.95, "Kritik"), (0.80, "Yüksek"), (0.50, "Orta"), (0.20, "Düşük"), (0.00, "Güvenli")]


def seviye_bul(risk):
    return next(ad for alt, ad in SEVIYELER if risk >= alt)


# ---------- Model ----------
TFIDF, SINIFLANDIRICI = MODEL[0], MODEL[-1]
PARCALAR = TFIDF.get_feature_names_out()
if hasattr(SINIFLANDIRICI, "calibrated_classifiers_"):   # Doğrusal SVM
    AGIRLIKLAR = np.mean([c.estimator.coef_[0] for c in SINIFLANDIRICI.calibrated_classifiers_], axis=0)
else:
    AGIRLIKLAR = getattr(SINIFLANDIRICI, "coef_", [None])[0]


def etkili_parcalar(sorgu, adet=5):
    """Modeli saldırı kararına en çok iten metin parçaları."""
    if AGIRLIKLAR is None:
        return []
    satir = TFIDF.transform([sorgu]).tocoo()
    etki = satir.data * AGIRLIKLAR[satir.col]
    sira = np.argsort(etki)[::-1]
    parcalar = [PARCALAR[satir.col[i]] for i in sira if etki[i] > 0]
    return [p for p in parcalar if p.strip()][:adet]


def analiz_et(sorgu):
    olasilik = float(MODEL.predict_proba([sorgu])[0, 1])
    bulgular, kural_puani = kurallari_uygula(sorgu)

    if re.fullmatch(r"[^\W_]+", normalize(sorgu)):
        risk, kaynak = min(olasilik, 0.10), "Tek kelime kuralı"     # "1" veya "Ahmet" saldırı olamaz
    elif kural_puani > olasilik:
        risk, kaynak = kural_puani, "Kural"
    else:
        risk, kaynak = olasilik, "Model"

    saldiri = risk >= ESIK
    return {
        "sorgu": sorgu,
        "saldiri": saldiri,
        "guven": min(99.9, round((risk if saldiri else 1 - risk) * 100, 1)),
        "risk": round(risk, 4),
        "seviye": seviye_bul(risk),
        "karar_kaynagi": kaynak,
        "model_olasiligi": round(olasilik, 4),
        "supheli_unsurlar": bulgular,
        "etkili_parcalar": etkili_parcalar(sorgu) if saldiri else [],
    }


# ---------- Geçmiş (SQLite) ----------
def baglan():
    vt = sqlite3.connect(VERITABANI)
    vt.row_factory = sqlite3.Row
    return vt


with closing(baglan()) as vt, vt:
    vt.execute("""CREATE TABLE IF NOT EXISTS gecmis (
        id INTEGER PRIMARY KEY AUTOINCREMENT, tarih TEXT, sorgu TEXT,
        saldiri INTEGER, guven REAL, risk REAL, seviye TEXT)""")


# ---------- Uç noktalar ----------
app = FastAPI(title="SQL Injection Tespit Servisi")


class Girdi(BaseModel):
    sorgu: str = Field(min_length=1, max_length=5000)


@app.post("/api/hizli-kontrol")
def hizli_kontrol(girdi: Girdi):
    """Yazarken çalışır. Yalnızca kurallara bakar, modeli çalıştırmaz ve kaydetmez."""
    bulgular, puan = kurallari_uygula(girdi.sorgu)
    durum = "tehlikeli" if puan > 0 else "supheli" if len(bulgular) >= 2 else "temiz"
    return {"durum": durum, "bulgular": [b["ad"] for b in bulgular]}


@app.post("/api/analiz")
def analiz(girdi: Girdi):
    """Model ve kurallarla tam analiz yapar, sonucu geçmişe kaydeder."""
    s = analiz_et(girdi.sorgu)
    s["tarih"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with closing(baglan()) as vt, vt:
        s["id"] = vt.execute(
            "INSERT INTO gecmis (tarih, sorgu, saldiri, guven, risk, seviye) VALUES (?, ?, ?, ?, ?, ?)",
            (s["tarih"], s["sorgu"], int(s["saldiri"]), s["guven"], s["risk"], s["seviye"])).lastrowid
    return s


@app.get("/api/gecmis")
def gecmisi_listele():
    """Bütün geçmiş analizler, en yenisi başta."""
    with closing(baglan()) as vt:
        satirlar = vt.execute("SELECT * FROM gecmis ORDER BY id DESC").fetchall()
    return [{**dict(s), "saldiri": bool(s["saldiri"])} for s in satirlar]


@app.delete("/api/gecmis")
def gecmisi_temizle():
    """Geçmişin tamamını siler."""
    with closing(baglan()) as vt, vt:
        silinen = vt.execute("DELETE FROM gecmis").rowcount
    return {"silinen": silinen}


@app.get("/api/metrikler")
def metrikleri_getir():
    """Karşılaştırılan bütün modellerin performansı."""
    return METRIKLER


# Web arayüzü (web/ klasörü) aynı adresten sunulur
if (KLASOR / "web").is_dir():
    app.mount("/", StaticFiles(directory=KLASOR / "web", html=True), name="web")
