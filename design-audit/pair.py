import sys, os
from PIL import Image, ImageDraw
names = sys.argv[2:]; dst = sys.argv[1]
W = 330
rows = []
for n in names:
    a = Image.open(f'before/{n}.png').convert('RGB'); b = Image.open(f'after/{n}.png').convert('RGB')
    h = int(a.height * W / a.width)
    rows.append((n, a.resize((W, h)), b.resize((W, h))))
H = max(r[1].height for r in rows) + 26
sheet = Image.new('RGB', (len(rows) * (2 * W + 30) + 10, H + 10), (110, 110, 110))
d = ImageDraw.Draw(sheet)
for i, (n, a, b) in enumerate(rows):
    x = 10 + i * (2 * W + 30)
    d.text((x, 6), n + '  PRZED', fill='white'); d.text((x + W + 8, 6), 'PO', fill='white')
    sheet.paste(a, (x, 24)); sheet.paste(b, (x + W + 8, 24))
sheet.save(dst)
