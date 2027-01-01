// app/api/admin/subscribers/export/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { format } from 'date-fns';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as XLSX from 'xlsx';

export const dynamic = 'force-dynamic';

interface SubscriberData {
  Email: string;
  Name: string;
  Status: string;
  'Subscribed Date': string;
  'Confirmed Date': string;
  'Unsubscribed Date': string;
  Preferences: string;
}

function toWinAnsiSafe(value: unknown): string {
  return String(value ?? '-')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');
}

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { format: exportFormat, subscriberIds } = await req.json();
    const sql = getDb();

    if (!Array.isArray(subscriberIds) || subscriberIds.length === 0) {
      return NextResponse.json({ error: 'No subscribers selected' }, { status: 400 });
    }

    const sanitizedIds = subscriberIds
      .map((id: unknown) => (typeof id === 'string' ? id.trim() : ''))
      .filter(Boolean);

    if (sanitizedIds.length === 0) {
      return NextResponse.json({ error: 'No valid subscriber IDs provided' }, { status: 400 });
    }

    // Parameterized array query (safe with Neon / postgres tagged templates)
    const subscribers = await sql`
      SELECT 
        id, 
        email, 
        name, 
        status, 
        TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') as created_at,
        TO_CHAR(confirmed_at, 'YYYY-MM-DD HH24:MI:SS') as confirmed_at,
        TO_CHAR(unsubscribed_at, 'YYYY-MM-DD HH24:MI:SS') as unsubscribed_at,
        preferences
      FROM subscribers
      WHERE id = ANY(${sanitizedIds}::uuid[])
      ORDER BY created_at DESC
    `;

    const data: SubscriberData[] = (subscribers as any[]).map((s: any) => ({
      Email: s.email,
      Name: s.name || '-',
      Status: s.status,
      'Subscribed Date': s.created_at,
      'Confirmed Date': s.confirmed_at || '-',
      'Unsubscribed Date': s.unsubscribed_at || '-',
      Preferences: s.preferences ? JSON.stringify(s.preferences) : 'None',
    }));

    // Handle PDF export
    if (exportFormat === 'pdf') {
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([612, 792]);
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      let y = 792 - 50;

      page.drawText('SpectrumCosmo - Subscribers Export', {
        x: 50,
        y,
        size: 18,
        font: fontBold,
        color: rgb(0.976, 0.451, 0.086),
      });

      y -= 30;
      page.drawText(`Total: ${data.length} subscribers`, {
        x: 50,
        y,
        size: 12,
        font,
        color: rgb(0.4, 0.4, 0.4),
      });

      y -= 18;
      page.drawText(`Generated: ${format(new Date(), 'MMMM d, yyyy h:mm a')}`, {
        x: 50,
        y,
        size: 10,
        font,
        color: rgb(0.6, 0.6, 0.6),
      });

      y -= 30;

      const headers = ['Email', 'Name', 'Status', 'Subscribed', 'Confirmed', 'Unsubscribed'];
      const colWidths = [140, 85, 65, 75, 75, 75];

      page.drawRectangle({
        x: 50,
        y: y - 15,
        width: 515,
        height: 20,
        color: rgb(0.95, 0.95, 0.95),
      });

      let xPos = 50;
      headers.forEach((header, i) => {
        page.drawText(header, {
          x: xPos + 4,
          y: y - 8,
          size: 8.5,
          font: fontBold,
          color: rgb(0.2, 0.2, 0.2),
        });
        xPos += colWidths[i];
      });

      y -= 26;

      const maxRows = 36;
      const rowsToShow = data.slice(0, maxRows);

      rowsToShow.forEach((row: SubscriberData) => {
        let xPos2 = 50;
        const rowData = [
          toWinAnsiSafe(row.Email).slice(0, 28),
          toWinAnsiSafe(row.Name).slice(0, 16),
          toWinAnsiSafe(row.Status).slice(0, 12),
          toWinAnsiSafe(row['Subscribed Date']).slice(0, 16),
          toWinAnsiSafe(row['Confirmed Date']).slice(0, 16),
          toWinAnsiSafe(row['Unsubscribed Date']).slice(0, 16),
        ];

        rowData.forEach((text, i) => {
          page.drawText(text, {
            x: xPos2 + 4,
            y: y - 2,
            size: 7.5,
            font,
            color: rgb(0.1, 0.1, 0.1),
          });
          xPos2 += colWidths[i];
        });

        y -= 18;
      });

      if (data.length > maxRows) {
        y -= 10;
        page.drawText(`... and ${data.length - maxRows} more subscribers`, {
          x: 50,
          y,
          size: 10,
          font,
          color: rgb(0.6, 0.6, 0.6),
        });
      }

      const pdfBytes = await pdfDoc.save();
      const pdfBuffer = Buffer.from(pdfBytes);

      return new NextResponse(pdfBuffer, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename=subscribers_${format(new Date(), 'yyyy-MM-dd')}.pdf`,
        },
      });
    }

    // Handle Excel export
    if (exportFormat === 'excel') {
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(data);

      worksheet['!cols'] = [
        { wch: 30 },
        { wch: 20 },
        { wch: 15 },
        { wch: 20 },
        { wch: 20 },
        { wch: 20 },
        { wch: 30 },
      ];

      XLSX.utils.book_append_sheet(workbook, worksheet, 'Subscribers');
      const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

      return new NextResponse(excelBuffer, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename=subscribers_${format(new Date(), 'yyyy-MM-dd')}.xlsx`,
        },
      });
    }

    // Handle CSV export
    const headers = Object.keys(data[0] || {});
    const csvRows = [
      headers.join(','),
      ...data.map((row: SubscriberData) =>
        headers
          .map((header: string) => {
            const value = row[header as keyof SubscriberData] || '';
            const safeValue = /^[=+\-@\t\r]/.test(String(value)) ? `'${value}` : String(value);
            return `"${safeValue.replace(/"/g, '""')}"`;
          })
          .join(',')
      ),
    ];
    const csvContent = csvRows.join('\n');

    return new NextResponse(csvContent, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename=subscribers_${format(new Date(), 'yyyy-MM-dd')}.csv`,
      },
    });
  } catch (error) {
    console.error('Export error:', error);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
