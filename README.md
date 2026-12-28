# Makine Öğrenmesiyle SQL Injection Tespiti

Girilen metnin SQL Injection içerip içermediğini tahmin eden bir web uygulaması. Bir makine öğrenmesi modeli (Doğrusal SVM) ile bilinen saldırı kalıplarını arayan kuralları birlikte kullanır.

**Hazırlayan:** Ravza Ekici

## Kurulum (Windows, Python 3.13)

```
git clone <repo-adresi>
cd <repo-klasoru>
py -m venv venv
venv\Scripts\activate
python -m pip install -r requirements.txt
```

## Uygulamayı çalıştırma

Eğitilmiş model repoda olduğu için veri setini indirmeye gerek yoktur.

```
python -m uvicorn sunucu:app
```

- Web arayüzü: http://127.0.0.1:8000
- Uç noktaların listesi: http://127.0.0.1:8000/docs

## Sonuçları baştan üretme

1. [Kaggle SQL Injection Dataset](https://www.kaggle.com/datasets/sajid576/sql-injection-dataset) sayfasından `Modified_SQL_Dataset.csv` dosyasını indirin. Proje klasöründe `veri` adlı bir klasör oluşturup dosyayı içine koyun.
   - Boyut: 2.284.050 bayt
   - SHA-256: `60af1d160dcc5c3f61440dc8f0c019e8898243951e283402857c10294c6f5cc5`
2. `1_veri_analizi.ipynb` dosyasındaki bütün hücreleri çalıştırın.
3. `2_model_gelistirme.ipynb` dosyasındaki bütün hücreleri çalıştırın.
4. `python 3_sistem_degerlendirme.py` komutunu çalıştırın.

Rastgelelik her yerde `random_state=42` ile sabittir.

## Sonuçlar (6.156 sorguluk test verisi)

| Model | F1 | Yanlış alarm | Kaçan saldırı |
|---|---|---|---|
| **Doğrusal SVM** | 0,9980 | 0 | 9 |
| Rastgele Orman | 0,9956 | 6 | 14 |
| Lojistik Regresyon | 0,9947 | 4 | 20 |
| Naive Bayes | 0,8088 | 1016 | 34 |

Kurallar eklendiğinde: F1 0,9976, 2 yanlış alarm, 9 kaçan saldırı.

## Tehlike seviyeleri

| Risk puanı | Seviye | Karar |
|---|---|---|
| 0,00 – 0,20 | Güvenli | Normal |
| 0,20 – 0,50 | Düşük | Normal |
| 0,50 – 0,80 | Orta | Saldırı |
| 0,80 – 0,95 | Yüksek | Saldırı |
| 0,95 – 1,00 | Kritik | Saldırı |

Alt sınır aralığa dahildir, üst sınır değildir (1,00 hariç).

## Uç noktalar

| Yöntem ve adres | Görev |
|---|---|
| `POST /api/hizli-kontrol` | Yazarken hızlı ön değerlendirme (yalnızca kurallar) |
| `POST /api/analiz` | Tam analiz (model + kurallar), sonucu kaydeder |
| `GET /api/gecmis` | Geçmiş analizleri listeler |
| `DELETE /api/gecmis` | Geçmişi temizler |
| `GET /api/metrikler` | Bütün modellerin metrikleri |

## Dosyalar

| Dosya | İçerik |
|---|---|
| `1_veri_analizi.ipynb` | Veri inceleme ve temizlik |
| `2_model_gelistirme.ipynb` | 4 modelin eğitimi ve karşılaştırması |
| `3_sistem_degerlendirme.py` | Model ile kuralların birlikte ölçülmesi |
| `ortak.py` | Metin hazırlama |
| `kurallar.py` | Saldırı kalıpları |
| `sunucu.py` | Arka uç (FastAPI) |
| `web/` | Arayüz (HTML, CSS, JavaScript) |

## Sınırlar

Bu bir ders projesidir. Her saldırıyı yakalayamaz. Gerçek uygulamalarda asıl korunma yöntemi parametreli sorgulardır.
