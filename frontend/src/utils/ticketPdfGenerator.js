import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';

/**
 * Generates and downloads a branded A4 e-ticket PDF for a JaganTravels booking.
 *
 * @param {object} booking - Booking record from the backend.
 * @param {object} [user] - Current logged-in user (optional fallback for passenger name/email).
 */
export async function generateTicketPdf(booking, user, mode = 'download') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  const bookingRef = booking.bookingReference || booking.bookingId || booking.id || 'JT-TICKET';
  const status = (booking.status || 'CONFIRMED').toUpperCase();
  const origin = booking.from || booking.origin || 'Origin';
  const destination = booking.to || booking.destination || 'Destination';
  const travelDate = booking.date || booking.journeyDate || booking.travelDate || '-';
  const departureTime = booking.boardingTime || booking.dep || booking.departureTime || '-';
  const arrivalTime = booking.droppingTime || booking.arr || booking.arrivalTime || '-';
  const busName = booking.busName || 'JaganTravels Coach';
  const busType = booking.busType || 'AC Sleeper / Seater';
  const rawSeats = booking.seatNumbers ?? booking.seats ?? booking.seatNumber ?? booking.seat;
  const seatNumbers = Array.isArray(rawSeats)
    ? rawSeats.join(', ')
    : (rawSeats || '-');
  const passengerName = booking.passengerName || user?.fullName || user?.name || 'Passenger';
  const passengerPhone = booking.passengerPhone || booking.mobile || booking.registeredMobile || user?.mobile || user?.phone || '-';
  const passengerEmail = booking.passengerEmail || booking.email || user?.email || '-';
  const totalFare = booking.totalAmount ?? booking.totalFare ?? booking.fare ?? 0;

  // Header Banner
  doc.setFillColor(79, 93, 179); // #4f5db3
  doc.rect(0, 0, pageWidth, 38, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('JaganTravels', margin, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Official E-Ticket & Boarding Pass', margin, 25);

  // Booking Reference & Status on right of header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Ref: ${bookingRef}`, pageWidth - margin, 16, { align: 'right' });

  doc.setFontSize(10);
  doc.text(`Status: ${status}`, pageWidth - margin, 24, { align: 'right' });

  // Route Summary Card
  let y = 48;
  doc.setFillColor(245, 247, 255);
  doc.setDrawColor(210, 218, 248);
  doc.roundedRect(margin, y, contentWidth, 34, 3, 3, 'FD');

  doc.setTextColor(31, 41, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${origin}  ->  ${destination}`, margin + 8, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(75, 85, 99);
  doc.text(`Travel Date: ${travelDate}`, margin + 8, y + 22);
  doc.text(`Departure: ${departureTime}   |   Arrival: ${arrivalTime}`, margin + 8, y + 29);

  // QR Code on right side of Route Summary
  const qrPayload = JSON.stringify({
    ref: bookingRef,
    route: `${origin}-${destination}`,
    date: travelDate,
    seats: seatNumbers,
    status,
  });

  try {
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 1,
      color: { dark: '#1f2937', light: '#ffffff' },
    });
    doc.addImage(qrDataUrl, 'PNG', pageWidth - margin - 30, y + 2, 28, 28);
  } catch {
    // Fallback if QR generation fails
    doc.setFontSize(8);
    doc.text('QR Unavailable', pageWidth - margin - 26, y + 18);
  }

  // Journey & Bus Details
  y += 44;
  doc.setTextColor(79, 93, 179);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Journey & Coach Details', margin, y);

  y += 4;
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, y, pageWidth - margin, y);

  y += 8;
  const drawRow = (label, value, xOffset = 0) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(107, 114, 128);
    doc.text(label, margin + xOffset, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    doc.text(String(value), margin + xOffset, y + 5.5);
  };

  drawRow('Coach / Operator', busName, 0);
  drawRow('Bus Type', busType, contentWidth / 2);
  y += 15;

  drawRow('Seat Number(s)', seatNumbers, 0);
  drawRow('Total Fare Paid', `INR ${Number(totalFare).toLocaleString('en-IN')}`, contentWidth / 2);
  y += 18;

  // Passenger Details
  doc.setTextColor(79, 93, 179);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Passenger Details', margin, y);

  y += 4;
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, y, pageWidth - margin, y);

  y += 8;
  drawRow('Passenger Name', passengerName, 0);
  drawRow('Phone', passengerPhone, contentWidth / 2);
  y += 15;

  drawRow('Email', passengerEmail, 0);
  y += 20;

  // Important Instructions
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(margin, y, contentWidth, 34, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(55, 65, 81);
  doc.text('Important Boarding Instructions', margin + 6, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text('- Please arrive at the boarding point at least 15 minutes before departure.', margin + 6, y + 15);
  doc.text('- Carry a valid government-issued photo ID along with this e-ticket.', margin + 6, y + 21);
  doc.text('- Present the QR code above to the conductor for quick verification.', margin + 6, y + 27);

  // Footer
  doc.setFontSize(8.5);
  doc.setTextColor(156, 163, 175);
  doc.text(
    `Generated by JaganTravels | ${new Date().toLocaleString()}`,
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 12,
    { align: 'center' }
  );

  if (mode === 'view') {
    window.open(doc.output('bloburl'), '_blank');
  } else {
    doc.save(`JaganTravels-Ticket-${bookingRef}.pdf`);
  }
}
