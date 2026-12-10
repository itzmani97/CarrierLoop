import { sendEmail } from "../utils/email.js";

async function testEmailService() {
  console.log("=== STARTING EMAIL SERVICE TESTS ===");

  try {
    console.log("Sending test email to verify service logger / transport output...");
    
    await sendEmail({
      to: "recipient@example.com",
      subject: "TMS Email Test Verification",
      text: "This is a successful test email verifying your CarrierLoop email service integration!",
      html: "<h3>Success!</h3><p>This is a successful test email verifying your CarrierLoop email service integration!</p>"
    });

    console.log("✅ Test email processed.");
    console.log("=== ALL EMAIL TESTS COMPLETED ===");

  } catch (err) {
    console.error("❌ Email test failed:", err.message);
  }
}

testEmailService();
