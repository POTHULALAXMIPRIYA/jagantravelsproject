package com.jagan.service;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import jakarta.mail.internet.MimeMessage;

@Service
public class MailService {

    @Autowired
    private JavaMailSender mailSender;

    private String formatJourneyDate(String dateStr) {
        if (dateStr == null) return "";
        try {
            java.time.LocalDate date = java.time.LocalDate.parse(dateStr);
            return date.format(java.time.format.DateTimeFormatter.ofPattern("dd MMM yyyy, EEEE", java.util.Locale.ENGLISH)).toUpperCase();
        } catch (Exception e) {
            return dateStr;
        }
    }

    private String calculateDuration(String start, String end) {
        if (start == null || end == null) return "11h 30m";
        try {
            java.time.LocalTime startTime = java.time.LocalTime.parse(start);
            java.time.LocalTime endTime = java.time.LocalTime.parse(end);
            java.time.Duration duration = java.time.Duration.between(startTime, endTime);
            if (duration.isNegative()) {
                duration = duration.plusDays(1);
            }
            long hours = duration.toHours();
            long mins = duration.toMinutes() % 60;
            return hours + "h " + mins + "m";
        } catch (Exception e) {
            return "11h 30m";
        }
    }

    public void sendBookingMail(
            String toEmail,
            String passengerName,
            String fromCity,
            String toCity,
            String seatNo,
            double fare,
            String journeyDate,
            String busName,
            String busType,
            String boardingPoint,
            String droppingPoint,
            String boardingTime,
            String droppingTime,
            String passengerGender,
            int passengerAge,
            String offerName,
            double offerAmount,
            double totalSavings,
            String bookingId
    ) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(toEmail);
            helper.setSubject("🚌 Jagan Travels - Booking Confirmation");

            String bookingTime = LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd MMM yyyy | hh:mm a"));
            String formattedJourneyDate = formatJourneyDate(journeyDate);
            String duration = calculateDuration(boardingTime, droppingTime);

            String html = "<!DOCTYPE html>" +
"<html>" +
"<head>" +
"  <meta charset='UTF-8'>" +
"  <meta name='viewport' content='width=device-width, initial-scale=1'>" +
"  <title>Booking Confirmation</title>" +
"</head>" +
"<body style=\"margin:0; padding:0; background-color:#f8fafc; font-family:system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#1e293b;\">" +
"  <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background-color:#f8fafc; padding:40px 0;\">" +
"    <tr>" +
"      <td align=\"center\">" +
"        <table width=\"900\" cellpadding=\"0\" cellspacing=\"0\" style=\"background-color:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e2e8f0; border-collapse:collapse; text-align:left; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03);\">" +
"          <tr>" +
"            <td style=\"padding:40px;\">" +
"              " +
"              <!-- Greeting & Savings Card Row -->" +
"              <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                <tr>" +
"                  <td valign=\"top\" style=\"padding-bottom:20px;\">" +
"                    <div style=\"font-size:32px; font-weight:700; color:#071d56;\">Hey " + passengerName + ",</div>" +
"                    <div style=\"font-size:24px; font-weight:700; color:#16a34a; margin-top:12px;\">🎉 Hurray!</div>" +
"                    <div style=\"font-size:16px; color:#475569; margin-top:8px;\">You have successfully booked your journey with Jagan Travels.</div>" +
"                    <div style=\"font-size:16px; color:#475569; margin-top:4px;\">You saved <span style=\"color:#16a34a; font-weight:700;\">₹" + String.format("%.2f", totalSavings) + "</span> on this booking.</div>" +
"                  </td>" +
"                  <td width=\"240\" align=\"right\" valign=\"top\" style=\"padding-bottom:20px;\">" +
"                    <!-- Savings Card -->" +
"                    <table width=\"220\" cellpadding=\"0\" cellspacing=\"0\" style=\"border:2px solid #d7dce8; border-radius:12px; overflow:hidden; background-color:#ffffff; border-collapse:collapse;\">" +
"                      <tr>" +
"                        <td style=\"padding:16px; background-color:#ffffff; font-size:22px; font-weight:700; color:#1e293b;\">" +
"                          <span style=\"background-color:#ffb700; padding:4px 8px; border-radius:4px; font-size:16px; margin-right:8px;\">🔖</span> ₹" + String.format("%.2f", offerAmount) + "" +
"                        </td>" +
"                      </tr>" +
"                      <tr>" +
"                        <td style=\"border-top:1px solid #e2e8f0; padding:12px 16px; background-color:#fafafa;\">" +
"                          <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td style=\"font-size:11px; font-weight:700; color:#64748b;\">TOTAL SAVINGS</td>" +
"                              <td align=\"right\" style=\"font-size:16px; font-weight:700; color:#16a34a;\">₹" + String.format("%.2f", totalSavings) + "</td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                      </tr>" +
"                    </table>" +
"                  </td>" +
"                </tr>" +
"              </table>" +
"              " +
"              <!-- Ticket Details Box -->" +
"              <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border:1px solid #cbd5e1; border-radius:12px; overflow:hidden; border-collapse:separate; margin-top:20px; background-color:#ffffff;\">" +
"                " +
"                <!-- Ticket Details Header -->" +
"                <tr style=\"background-color:#0b235d;\">" +
"                  <td colspan=\"3\" style=\"padding:18px 24px; background-color:#0b235d;\">" +
"                    <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                      <tr>" +
"                        <td style=\"font-size:18px; font-weight:700; color:#ffffff;\">🎫 TICKET DETAILS</td>" +
"                        <td align=\"right\" style=\"font-size:14px; color:#94a3b8;\">Booking ID <strong style=\"color:#ffffff;\">" + bookingId + "</strong></td>" +
"                      </tr>" +
"                    </table>" +
"                  </td>" +
"                </tr>" +
"                " +
"                <!-- Date, Booking Time, Departure Time Grid -->" +
"                <tr>" +
"                  <td colspan=\"3\" style=\"padding:24px;\">" +
"                    <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                      <tr>" +
"                        <!-- Journey Date -->" +
"                        <td width=\"33%\" valign=\"top\">" +
"                          <table cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td valign=\"top\" style=\"padding-right:12px;\"><img src=\"https://img.icons8.com/ios-filled/50/2563eb/calendar.png\" width=\"24\" height=\"24\" style=\"vertical-align:middle; display:inline-block;\" /></td>" +
"                              <td valign=\"top\">" +
"                                <div style=\"font-size:13px; color:#64748b; font-weight:600;\">Journey Date</div>" +
"                                <div style=\"font-size:18px; font-weight:700; color:#1e293b; margin-top:4px;\">" + formattedJourneyDate + "</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                        <!-- Vertical Divider -->" +
"                        <td width=\"1\" style=\"background-color:#e2e8f0;\"></td>" +
"                        <!-- Booking Time -->" +
"                        <td width=\"33%\" valign=\"top\" style=\"padding-left:24px;\">" +
"                          <table cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td valign=\"top\" style=\"padding-right:12px;\"><img src=\"https://img.icons8.com/ios-filled/50/2563eb/clock.png\" width=\"24\" height=\"24\" style=\"vertical-align:middle; display:inline-block;\" /></td>" +
"                              <td valign=\"top\">" +
"                                <div style=\"font-size:13px; color:#64748b; font-weight:600;\">Booking Time</div>" +
"                                <div style=\"font-size:18px; font-weight:700; color:#1e293b; margin-top:4px;\">" + bookingTime + "</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                        <!-- Vertical Divider -->" +
"                        <td width=\"1\" style=\"background-color:#e2e8f0;\"></td>" +
"                        <!-- Departure Time -->" +
"                        <td width=\"33%\" valign=\"top\" style=\"padding-left:24px;\">" +
"                          <table cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td valign=\"top\" style=\"padding-right:12px;\"><img src=\"https://img.icons8.com/ios-filled/50/2563eb/bus.png\" width=\"24\" height=\"24\" style=\"vertical-align:middle; display:inline-block;\" /></td>" +
"                              <td valign=\"top\">" +
"                                <div style=\"font-size:13px; color:#64748b; font-weight:600;\">Departure Time</div>" +
"                                <div style=\"font-size:22px; font-weight:800; color:#1e293b; margin-top:2px;\">" + boardingTime + "</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                      </tr>" +
"                    </table>" +
"                  </td>" +
"                </tr>" +
"                " +
"                <!-- Border Line -->" +
"                <tr>" +
"                  <td colspan=\"3\" style=\"border-top:1px solid #cbd5e1; height:1px; padding:0; line-height:1px; font-size:1px;\">&nbsp;</td>" +
"                </tr>" +
"                " +
"                <!-- Trip FROM / TO Connection Detail Card -->" +
"                <tr>" +
"                  <td colspan=\"3\" style=\"padding:24px 40px; background-color:#f8fafc;\">" +
"                    <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                      <tr>" +
"                        <!-- FROM Node -->" +
"                        <td width=\"35%\" valign=\"top\">" +
"                          <span style=\"background-color:#e0f2fe; color:#0369a1; padding:4px 12px; border-radius:12px; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;\">FROM</span>" +
"                          <div style=\"font-size:24px; font-weight:800; color:#0f172a; margin-top:8px;\">" + fromCity + "</div>" +
"                          <div style=\"font-size:13px; color:#64748b; margin-top:4px; font-weight:500;\">" + boardingPoint + "</div>" +
"                          <div style=\"font-size:16px; font-weight:700; color:#2563eb; margin-top:6px;\">" + boardingTime + "</div>" +
"                        </td>" +
"                        <!-- Connecting Indicator -->" +
"                        <td width=\"30%\" align=\"center\" valign=\"middle\">" +
"                          <div style=\"font-size:12px; color:#94a3b8; margin-bottom:8px; font-weight:700; white-space:nowrap;\">" +
"                            ---------- <img src=\"https://img.icons8.com/ios-filled/50/94a3b8/bus.png\" width=\"20\" height=\"20\" style=\"vertical-align:middle; display:inline-block; margin:0 4px;\" /> ----------" +
"                          </div>" +
"                          <div style=\"font-size:13px; font-weight:800; color:#2563eb; background-color:#eff6ff; padding:4px 12px; border-radius:12px; display:inline-block; border:1px solid #bfdbfe;\">" +
"                            " + duration + "" +
"                          </div>" +
"                        </td>" +
"                        <!-- TO Node -->" +
"                        <td width=\"35%\" align=\"right\" valign=\"top\">" +
"                          <span style=\"background-color:#e0f2fe; color:#0369a1; padding:4px 12px; border-radius:12px; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px;\">TO</span>" +
"                          <div style=\"font-size:24px; font-weight:800; color:#0f172a; margin-top:8px;\">" + toCity + "</div>" +
"                          <div style=\"font-size:13px; color:#64748b; margin-top:4px; font-weight:500;\">" + droppingPoint + "</div>" +
"                          <div style=\"font-size:16px; font-weight:700; color:#16a34a; margin-top:6px;\">" + droppingTime + "</div>" +
"                        </td>" +
"                      </tr>" +
"                    </table>" +
"                  </td>" +
"                </tr>" +
"                " +
"                <!-- Border Line -->" +
"                <tr>" +
"                  <td colspan=\"3\" style=\"border-top:1px solid #cbd5e1; height:1px; padding:0; line-height:1px; font-size:1px;\">&nbsp;</td>" +
"                </tr>" +
"                " +
"                <!-- BUS DETAILS & TICKET PRICE -->" +
"                <tr>" +
"                  <td colspan=\"3\" style=\"padding:24px;\">" +
"                    <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                      <tr>" +
"                        <!-- Bus Details -->" +
"                        <td width=\"50%\" valign=\"top\">" +
"                          <table cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td valign=\"top\" style=\"padding-right:12px;\"><img src=\"https://img.icons8.com/ios-filled/50/2563eb/bus.png\" width=\"24\" height=\"24\" style=\"vertical-align:middle; display:inline-block;\" /></td>" +
"                              <td valign=\"top\">" +
"                                <div style=\"font-size:13px; color:#64748b; font-weight:600; text-transform:uppercase;\">BUS DETAILS</div>" +
"                                <div style=\"font-size:16px; font-weight:700; color:#1e293b; margin-top:4px;\">" + busName + "</div>" +
"                                <div style=\"font-size:13px; color:#64748b; margin-top:2px;\">" + busType + "</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                        <!-- Ticket Price -->" +
"                        <td width=\"50%\" valign=\"top\" style=\"padding-left:24px; border-left:1px solid #e2e8f0;\">" +
"                          <table cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td valign=\"top\" style=\"padding-right:12px;\"><img src=\"https://img.icons8.com/ios-filled/50/16a34a/price-tag.png\" width=\"24\" height=\"24\" style=\"vertical-align:middle; display:inline-block;\" /></td>" +
"                              <td valign=\"top\">" +
"                                <div style=\"font-size:13px; color:#64748b; font-weight:600; text-transform:uppercase;\">TICKET PRICE</div>" +
"                                <div style=\"font-size:22px; font-weight:800; color:#16a34a; margin-top:2px;\">₹" + String.format("%.2f", fare) + "</div>" +
"                                <div style=\"font-size:12px; color:#64748b; margin-top:2px;\">Inclusive of GST</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                      </tr>" +
"                    </table>" +
"                  </td>" +
"                </tr>" +
"                " +
"                <!-- PASSENGER DETAILS Title Bar -->" +
"                <tr>" +
"                  <td colspan=\"3\" style=\"background-color:#edf5ff; padding:12px 24px; border-top:1px solid #cbd5e1; border-bottom:1px solid #cbd5e1;\">" +
"                    <span style=\"font-size:15px; font-weight:700; color:#16336b;\"><img src=\"https://img.icons8.com/ios-filled/50/16336b/user.png\" width=\"20\" height=\"20\" style=\"vertical-align:middle; display:inline-block; margin-right:8px;\" /> PASSENGER DETAILS</span>" +
"                  </td>" +
"                </tr>" +
"                " +
"                <!-- Passenger Details Table Grid -->" +
"                <tr>" +
"                  <td colspan=\"3\" style=\"padding:24px;\">" +
"                    <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                      <tr>" +
"                        <!-- Col 1 -->" +
"                        <td width=\"50%\" valign=\"top\">" +
"                          <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td style=\"padding-bottom:16px;\">" +
"                                <div style=\"font-size:12px; color:#64748b; font-weight:600;\">Passenger Name</div>" +
"                                <div style=\"font-size:16px; font-weight:700; color:#0f172a; margin-top:4px;\">" + passengerName + "</div>" +
"                              </td>" +
"                            </tr>" +
"                            <tr>" +
"                              <td style=\"padding-bottom:16px;\">" +
"                                <div style=\"font-size:12px; color:#64748b; font-weight:600;\">Gender</div>" +
"                                <div style=\"font-size:16px; font-weight:700; color:#0f172a; margin-top:4px; text-transform:capitalize;\">" + passengerGender + "</div>" +
"                              </td>" +
"                            </tr>" +
"                            <tr>" +
"                              <td>" +
"                                <div style=\"font-size:12px; color:#64748b; font-weight:600;\">Age</div>" +
"                                <div style=\"font-size:16px; font-weight:700; color:#0f172a; margin-top:4px;\">" + passengerAge + "</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                        <!-- Col 2 -->" +
"                        <td width=\"50%\" valign=\"top\" style=\"padding-left:24px;\">" +
"                          <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td style=\"padding-bottom:16px;\">" +
"                                <div style=\"font-size:12px; color:#64748b; font-weight:600;\">Seat Number</div>" +
"                                <div style=\"font-size:18px; font-weight:800; color:#2563eb; margin-top:4px;\"><img src=\"https://img.icons8.com/ios-filled/50/2563eb/chair.png\" width=\"18\" height=\"18\" style=\"vertical-align:middle; display:inline-block; margin-right:4px;\" /> " + seatNo + "</div>" +
"                              </td>" +
"                            </tr>" +
"                            <tr>" +
"                              <td style=\"padding-bottom:16px;\">" +
"                                <div style=\"font-size:12px; color:#64748b; font-weight:600;\">Booking Status</div>" +
"                                <div style=\"margin-top:6px; display:inline-block; background-color:#d1fae5; color:#065f46; font-size:12px; font-weight:700; padding:4px 12px; border-radius:12px; text-transform:uppercase;\">✓ CONFIRMED</div>" +
"                              </td>" +
"                            </tr>" +
"                            <tr>" +
"                              <td>" +
"                                <div style=\"font-size:12px; color:#64748b; font-weight:600;\">Booked On</div>" +
"                                <div style=\"font-size:15px; font-weight:700; color:#0f172a; margin-top:4px;\">" + bookingTime + "</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                      </tr>" +
"                    </table>" +
"                  </td>" +
"                </tr>" +
"              </table>" +
"              " +
"              <!-- IMPORTANT INSTRUCTIONS Box -->" +
"              <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background-color:#fff8e6; border-left:6px solid #f59e0b; border-radius:8px; margin-top:30px; border-collapse:collapse;\">" +
"                <tr>" +
"                  <td valign=\"top\" style=\"padding:24px;\">" +
"                    <div style=\"font-size:16px; font-weight:700; color:#b45309;\">⚠️ IMPORTANT INSTRUCTIONS</div>" +
"                    <ul style=\"margin:12px 0 0 0; padding-left:20px; font-size:14px; color:#78350f; line-height:1.6;\">" +
"                      <li style=\"margin-bottom:8px;\">Please arrive at the boarding point at least 30 minutes before departure.</li>" +
"                      <li style=\"margin-bottom:8px;\">Carry a valid ID proof during your journey.</li>" +
"                      <li style=\"margin-bottom:8px;\">Food and water are not allowed inside the bus.</li>" +
"                      <li>This is a computer generated ticket. No signature required.</li>" +
"                    </ul>" +
"                  </td>" +
"                  <td width=\"260\" align=\"right\" valign=\"middle\" style=\"padding:24px;\">" +
"                    <img src=\"cid:bus\" width=\"240\" style=\"display:block; border-radius:8px; max-width:100%; height:auto;\" />" +
"                  </td>" +
"                </tr>" +
"              </table>" +
"              " +
"              <!-- Support Banner Footer -->" +
"              <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background-color:#f0f7ff; border-radius:12px; margin-top:30px; border-collapse:collapse;\">" +
"                <tr>" +
"                  <td style=\"padding:20px 24px;\">" +
"                    <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">" +
"                      <tr>" +
"                        <td valign=\"middle\">" +
"                          <table cellpadding=\"0\" cellspacing=\"0\">" +
"                            <tr>" +
"                              <td style=\"font-size:28px; padding-right:12px;\">🎧</td>" +
"                              <td>" +
"                                <div style=\"font-size:15px; font-weight:700; color:#1e3a8a;\">Need Help?</div>" +
"                                <div style=\"font-size:13px; color:#475569;\">We're here for you 24/7</div>" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                        <td align=\"right\" valign=\"middle\">" +
"                          <table cellpadding=\"0\" cellspacing=\"0\" style=\"text-align:right;\">" +
"                            <tr>" +
"                              <td style=\"font-size:14px; font-weight:700; color:#1e3a8a; padding-bottom:4px;\">" +
"                                📞 +91 98765 43210" +
"                              </td>" +
"                            </tr>" +
"                            <tr>" +
"                              <td style=\"font-size:13px; font-weight:600; color:#2563eb;\">" +
"                                ✉ support@jagantravels.com" +
"                              </td>" +
"                            </tr>" +
"                          </table>" +
"                        </td>" +
"                      </tr>" +
"                    </table>" +
"                  </td>" +
"                </tr>" +
"              </table>" +
"              " +
"            </td>" +
"          </tr>" +
"        </table>" +
"      </td>" +
"    </tr>" +
"  </table>" +
"</body>" +
"</html>";

            helper.setText(html, true);
            helper.addInline("bus", new ClassPathResource("static/images/bus1.png"));
            mailSender.send(message);

            System.out.println("===========================================");
            System.out.println(" Booking Confirmation Mail Sent Successfully");
            System.out.println(" Passenger : " + passengerName);
            System.out.println(" Email     : " + toEmail);
            System.out.println("===========================================");
        } catch (Exception e) {
            System.out.println("Failed to Send Mail");
            e.printStackTrace();
        }
    }

    public void sendSimpleMail(String toEmail, String subject, String body) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(body, false);
            mailSender.send(message);
            System.out.println("Simple Email Sent successfully to: " + toEmail);
        } catch (Exception e) {
            System.out.println("Failed to Send Simple Mail: " + e.getMessage());
        }
    }

}