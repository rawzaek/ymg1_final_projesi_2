"""Notebook ve arka ucun birlikte kullandığı metin hazırlama fonksiyonu."""
import re
from urllib.parse import unquote_plus


def normalize(metin):
    """Sorguyu modele vermeden önce tek bir biçime getirir."""
    metin = str(metin)
    if re.search(r"%[0-9a-fA-F]{2}", metin):          # %27 -> ' gibi URL kodlarını çöz
        metin = unquote_plus(metin)
    metin = re.sub(r"/\*.*?\*/", " ", metin)          # /**/ yorumlarını boşluğa çevir
    return re.sub(r"\s+", " ", metin).strip().lower()  # boşlukları teke indir, küçült
