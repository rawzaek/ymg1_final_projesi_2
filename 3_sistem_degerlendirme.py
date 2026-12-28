"""Model tek başına ve model + kurallar, aynı test verisinde karşılaştırılır."""
import pandas as pd
from sklearn.metrics import confusion_matrix, f1_score
from sklearn.model_selection import StratifiedGroupKFold

from sunucu import ESIK, analiz_et

veri = pd.read_csv("veri/temiz_veri.csv", keep_default_na=False)
tek_kelime = (veri["Label"] == 1) & veri["Query"].str.fullmatch(r"[A-Za-z0-9]+")
veri = veri[~tek_kelime].reset_index(drop=True)
bolucu = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)   # 2. notebook ile aynı bölme
_, test = next(bolucu.split(veri["Query"], veri["Label"], veri["sablon"]))
veri = veri.iloc[test]

sonuc = [analiz_et(s) for s in veri["Query"]]
y = veri["Label"]
for ad, tahmin in [("Yalnızca model", [s["model_olasiligi"] >= ESIK for s in sonuc]),
                   ("Model + kurallar", [s["saldiri"] for s in sonuc])]:
    dn, yp, yn, dp = confusion_matrix(y, tahmin).ravel()
    print(f"{ad:17} F1={f1_score(y, tahmin):.4f}  yanlış alarm={yp}  kaçan saldırı={yn}")

print("\nKendi örneklerimiz:")
for o in ["Ahmet Yılmaz", "O'Brien", "ravza@example.com", "1", "Union Square hotel", "siyah or beyaz",
          "SELECT * FROM users WHERE id = 5", "' OR '1'='1", "admin' --", "1' AND SLEEP(5)-- -",
          "%27%20OR%201%3D1--", "1/**/UNION/**/SELECT/**/1,2",
          "1 UNION SELECT username, password FROM users", "1; DROP TABLE users"]:
    s = analiz_et(o)
    print(f"  {'SALDIRI' if s['saldiri'] else 'normal':8}{s['seviye']:9}risk={s['risk']:.2f}  {s['karar_kaynagi']:18}{o}")
