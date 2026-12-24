import io

def excel(rows):
    from openpyxl import Workbook
    from openpyxl.cell import WriteOnlyCell
    if not isinstance(rows,list) or len(rows)>30000:
        raise ValueError()
    wb=Workbook(write_only=True)
    sheet=wb.create_sheet('SongPort')
    sheet.freeze_panes='B2'
    for k,width in zip('ABCDEFG',[10,44,36,44,14,24,42]):
        sheet.column_dimensions[k].width=width
    for row in rows:
        if not isinstance(row,list) or len(row) not in (6,7): raise ValueError()
        cells=[]
        for value in row:
            cell=WriteOnlyCell(sheet,value=str(value))
            cell.data_type='s'
            cells.append(cell)
        sheet.append(cells)
    buf=io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
