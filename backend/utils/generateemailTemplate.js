export const generateEmailTemplate = (userName, password, url) => {
    const safeName =
      typeof userName === "string" && userName.trim() ? userName.trim() : "Supplier";
    const safeUrl = url || "#";
    return `
    <!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome Email</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      background-color: #f4f4f4;
      margin: 0;
      padding: 0;
    }
    .email-container {
      max-width: 600px;
      margin: 20px auto;
      background: #ffffff;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 0 10px rgba(0, 0, 0, 0.1);
    }
    .email-header {
      display: flex;
      align-items: center;
      border-bottom: 2px solid #007bff;
      padding-bottom: 15px;
    }
    .email-header img {
      max-width: 160px;
      margin-right: 20px;
      text-transform: uppercase;
    }
    .email-header h1 {
      font-size: 24px;
      color: #333;
      margin: 0;
      text-transform: uppercase;
    }
    .email-body {
      text-align: left;
      color: #555;
      padding: 20px 0;
    }
    .email-body p {
      font-size: 15px;
      line-height: 1.6;
    }
    .email-body .login-details {
      background: #f1f1f1;
      padding: 10px;
      border-radius: 5px;
      font-size: 15px;
    }
    .email-footer {
      margin-top: 20px;
      text-align: center;
      font-size: 13px;
      color: #777;
      border-top: 1px solid #ddd;
      padding-top: 15px;
    }
    .btn {
      background-color: #007bff;
      color: white;
      text-decoration: none;
      padding: 12px 22px;
      border-radius: 5px;
      display: inline-block;
      font-size: 15px;
      font-weight: bold;
      margin-top: 15px;
    }
    .btn:hover {
      background-color: #0056b3;
    }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="email-header">
      <img src="https://s19538.pcdn.co/wp-content/uploads/2018/01/Visteon-2016-Logo-e1540562167496.png" alt="Company Logo">
      <h1>WELCOME TO OUR SERVICE!</h1>
    </div>
    <div class="email-body">
      <p>Dear <strong>${safeName.charAt(0).toUpperCase() + safeName.slice(1)}</strong>,</p>
      <p>We’re thrilled to have you on board! Your account has been created successfully. Below are your login details:</p>
      <div class="login-details">
        <p><strong>Username:</strong> ${safeName}</p>
        <p><strong>Password:</strong> ${password}</p>
      </div>
      <p>To get started, click the button below to log in:</p>
      <p style="text-align: center;"><a href="${safeUrl}" class="btn">Log in to Your Account</a></p>
      <p>If you have any questions, feel free to contact our support team at <a href="mailto:support@visteon.com">support@visteon.com</a>.</p>
      <p>Thank you for joining us!</p>
    </div>
    <div class="email-footer">
      <p>Best Regards,<br>Visteon Team</p>
    </div>
  </div>
</body>
</html>


`;
  };
  