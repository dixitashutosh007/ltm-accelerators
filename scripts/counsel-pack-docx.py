"""Turns the counsel pack (pandoc output) into a print-ready Word file: A4 landscape, bordered tables sized by content,
repeated header rows, confidential header and page numbers. Usage: pandoc PACK.md -f gfm -o raw.docx; python3 this.py raw.docx out.docx"""
import re, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(src); files = {n: z.read(n) for n in z.namelist()}
doc = files['word/document.xml'].decode()
# Landscape A4, 0.75in margins, header and footer references.
sect = ('<w:sectPr><w:headerReference w:type="default" r:id="rIdHdrX"/><w:footerReference w:type="default" r:id="rIdFtrX"/>'
        '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>')
doc = re.sub(r'<w:sectPr\s*/>|<w:sectPr.*?</w:sectPr>', sect, doc, count=1, flags=re.S)
assert 'w:orient="landscape"' in doc
# Column widths by content: share of the 14,678-twip text width, by each column's typical text length.
TOTAL = 16838 - 2 * 1080
def widths(tbl):
    rows = re.findall(r'<w:tr>.*?</w:tr>', tbl, flags=re.S)
    cols = None
    for r in rows:
        cells = [len(''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', c))) for c in re.findall(r'<w:tc>.*?</w:tc>', r, flags=re.S)]
        cols = [[] for _ in cells] if cols is None else cols
        for i, n in enumerate(cells[:len(cols)]): cols[i].append(n)
    import statistics
    head = [max((len(w) for w in re.findall(r'\S+', h)), default=0) for h in [''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', c)) for c in re.findall(r'<w:tc>.*?</w:tc>', rows[0], flags=re.S)]]
    score = [max(12, head[i] + 3 if i < len(head) else 0, min(120, statistics.median(c) if c else 6)) ** 0.85 for i, c in enumerate(cols)]
    w = [int(TOTAL * s / sum(score)) for s in score]
    w[-1] += TOTAL - sum(w)
    return w
def fixtbl(m):
    tbl = m.group(0); w = widths(tbl)
    tbl = re.sub(r'<w:tblGrid>.*?</w:tblGrid>', '<w:tblGrid>' + ''.join(f'<w:gridCol w:w="{x}"/>' for x in w) + '</w:tblGrid>', tbl, flags=re.S)
    def row(rm):
        i = iter(w)
        return re.sub(r'<w:tcPr\s*/>', lambda _: f'<w:tcPr><w:tcW w:type="dxa" w:w="{next(i, w[-1])}"/></w:tcPr>', rm.group(0))
    tbl = re.sub(r'<w:tr>.*?</w:tr>', row, tbl, flags=re.S)
    return tbl.replace('<w:tblLayout w:type="autofit"/>', '<w:tblLayout w:type="fixed"/>')

# Full-width tables with borders, repeated header rows, rows not split across pages.
B = ''.join(f'<w:{s} w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>' for s in ['top','left','bottom','right','insideH','insideV'])
doc = doc.replace('<w:tblW w:type="auto" w:w="0" />', f'<w:tblW w:type="dxa" w:w="14678" /><w:tblBorders>{B}</w:tblBorders><w:tblLayout w:type="autofit"/>')
doc = doc.replace('<w:tr><w:trPr><w:tblHeader w:val="true" /></w:trPr>', '<w:tr><w:trPr><w:cantSplit/><w:tblHeader w:val="true" /></w:trPr>')
doc = doc.replace('<w:tr><w:tc>', '<w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc>')
doc = re.sub(r'<w:tbl>.*?</w:tbl>', fixtbl, doc, flags=re.S)
files['word/document.xml'] = doc.encode()
# Header (confidential) and footer (page numbers).
W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
files['word/headerX.xml'] = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr {W}><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="7F7F7F"/></w:rPr><w:t>Confidential: LTM internal and counsel only. Draft for legal review.</w:t></w:r></w:p></w:hdr>'.encode()
files['word/footerX.xml'] = (f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr {W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'
  '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">Well-Architected IQ BFSI overlay: counsel pack · page </w:t></w:r>'
  '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>').encode()
rels = files['word/_rels/document.xml.rels'].decode()
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
rels = rels.replace('</Relationships>', f'<Relationship Id="rIdHdrX" Type="{R}/header" Target="headerX.xml"/><Relationship Id="rIdFtrX" Type="{R}/footer" Target="footerX.xml"/></Relationships>')
files['word/_rels/document.xml.rels'] = rels.encode()
ct = files['[Content_Types].xml'].decode()
ct = ct.replace('</Types>', '<Override PartName="/word/headerX.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footerX.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>')
files['[Content_Types].xml'] = ct.encode()
# Styles: Arial body 10pt, table text 8.5pt, tighter table paragraphs, heading fonts.
st = files['word/styles.xml'].decode()
st = re.sub(r'<w:rFonts [^>]*/>', '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/>', st)
st = re.sub(r'(<w:docDefaults>.*?<w:rPr>)(.*?)(</w:rPr>)', lambda m: m.group(1) + re.sub(r'<w:sz w:val="\d+"\s*/>|<w:szCs w:val="\d+"\s*/>', '', m.group(2)) + '<w:sz w:val="20"/><w:szCs w:val="20"/>' + m.group(3), st, count=1, flags=re.S)
i = st.index('w:styleId="Table"'); j = st.index('<w:tblPr>', i)
st = st[:j] + '<w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr><w:rPr><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>' + st[j:]
st = st.replace('<w:top w:type="dxa" w:w="0" />', '<w:top w:type="dxa" w:w="40" />', 1).replace('<w:bottom w:type="dxa" w:w="0" />', '<w:bottom w:type="dxa" w:w="40" />', 1)
k = st.index('<w:tblStylePr w:type="firstRow">', i); m = st.index('<w:tcPr>', k)
st = st[:m] + '<w:rPr><w:b/><w:bCs/></w:rPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="E7ECF3"/>' + st[m+len('<w:tcPr>'):]
files['word/styles.xml'] = st.encode()
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as o:
    for n, b in files.items():
        if not n.endswith('/'): o.writestr(n, b)
