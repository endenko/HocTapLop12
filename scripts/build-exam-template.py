"""Build the included Word template with plain OOXML paragraphs."""
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED

paragraphs = [
    ('PHẦN I. TRẮC NGHIỆM', False),
]
for i in range(1, 10):
    paragraphs.extend([
        (f'Câu {i}. (NB - NLc - 1đ)', False),
        (f'Nội dung câu hỏi trắc nghiệm số {i}', False),
        ('A. Phương án A', False), ('B. Phương án B', True),
        ('C. Phương án C', False), ('D. Phương án D', False),
    ])
paragraphs.extend([
    ('PHẦN II. ĐÚNG/SAI', False), ('Câu 1. (1đ)', False),
    ('Viết tình huống cho bốn nhận định sau.', False),
    ('a) (NB - NLa) Nhận định thứ nhất [Đ]', False),
    ('b) (TH - NLb) Nhận định thứ hai [S]', False),
    ('c) (VD - NLd) Nhận định thứ ba [Đ]', False),
    ('d) (VD - NLe) Nhận định thứ tư [S]', False),
])
xml = ['<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>']
for text, red in paragraphs:
    style = '<w:rPr><w:color w:val="FF0000"/></w:rPr>' if red else ''
    xml.append(f'<w:p><w:r>{style}<w:t>{escape(text)}</w:t></w:r></w:p>')
xml.append('</w:body></w:document>')
target = Path(__file__).resolve().parents[1] / 'public/assessment/templates/exam-template.docx'
target.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(target, 'w', ZIP_DEFLATED) as archive:
    archive.writestr('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
    archive.writestr('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    archive.writestr('word/document.xml', ''.join(xml))
