"""Bilinen SQL Injection kalıpları. Modelin yanında ikinci kontrol olarak çalışır."""
import re

from ortak import normalize

# (ad, desen, puan, açıklama)
# puan >= 0.90 : güçlü kural, tek başına "saldırı" dedirtir
# puan == 0    : zayıf işaret, yalnızca şüpheli unsur olarak gösterilir
KURALLAR = [
    ("Her zaman doğru koşul", r"\b(?:or|and)\b\s*\(?\s*(['\"]?)(\w+)\1\s*=\s*\1\2\b", 0.97,
     "1=1 gibi her zaman doğru olan bir koşul eklenmiş."),
    ("UNION ile veri çekme", r"^(?!select\b|with\b|\().*?\bunion\s+(?:all\s+|distinct\s+)?select\b", 0.95,
     "Girdiye başka bir tablodan veri çeken UNION SELECT eklenmiş."),
    ("İkinci komut ekleme", r";\s*(?:drop|delete|truncate|exec|shutdown)\b", 0.97,
     "Noktalı virgülden sonra silme veya çalıştırma komutu var."),
    ("Zaman gecikmesi", r"\b(?:sleep|benchmark|pg_sleep)\s*\(\s*[\d(]|\bwaitfor\s+delay\b", 0.97,
     "Veritabanını bekleterek bilgi sızdırma yöntemi."),
    ("Tırnak ve yorum", r"['\"]\s*\)*\s*(?:--|#|/\*)", 0.90,
     "Tırnakla metin kapatılıp sorgunun devamı yorum yapılmış."),
    ("Tehlikeli fonksiyon", r"\bxp_cmdshell\b|\bload_file\s*\(|\binto\s+(?:out|dump)file\b|\b(?:extractvalue|updatexml)\s*\(", 0.95,
     "Dosya okuma, komut çalıştırma veya hata üzerinden veri sızdırma fonksiyonu."),
    ("Tırnak işareti", r"['\"]", 0, "Tırnak, sorgudaki metni erken kapatmak için kullanılabilir."),
    ("Yorum işareti", r"--|#|/\*", 0, "Yorum, sorgunun geri kalanını devre dışı bırakabilir."),
    ("Mantıksal karşılaştırma", r"\b(?:or|and)\b[^=<>]{0,40}[=<>]", 0, "OR/AND ile koşul eklenmiş."),
    ("SQL komutu", r"\b(?:select|insert|update|delete|drop|union|alter|truncate|exec)\b", 0, "SQL komut kelimesi geçiyor."),
]
DERLI = [(ad, re.compile(desen, re.S), puan, aciklama) for ad, desen, puan, aciklama in KURALLAR]


def kurallari_uygula(sorgu):
    """Eşleşen kuralları ve en yüksek kural puanını döndürür."""
    metin = normalize(sorgu)
    bulgular, en_yuksek = [], 0.0
    for ad, desen, puan, aciklama in DERLI:
        eslesme = desen.search(metin)
        if eslesme:
            bulgular.append({"ad": ad, "parca": eslesme.group(0)[-60:], "guclu": puan > 0, "aciklama": aciklama})
            en_yuksek = max(en_yuksek, puan)
    return bulgular, en_yuksek
