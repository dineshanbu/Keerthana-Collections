export interface DefaultEmailTemplateSeed {
  templateKey: string;
  name: string;
  category: 'auth' | 'transactional' | 'promotional';
  subject: string;
  preheader: string;
  variablesJson: string[];
  htmlBody: string;
  textBody: string;
}

function wrapBrandEmailLayout(title: string, innerHtml: string, footerNote = ''): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8F1EA;font-family:'Segoe UI',Helvetica,Arial,sans-serif;color:#2E1C21;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8F1EA;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#FFFDFB;border:1px solid #E5D1BA;border-radius:16px;overflow:hidden;">
          <tr>
            <td align="center" style="background:linear-gradient(135deg,#800E30 0%,#5A0820 100%);padding:24px 24px 20px;">
              <div style="font-size:11px;letter-spacing:2.4px;text-transform:uppercase;color:#F6E1B7;font-weight:700;margin-bottom:4px;">HANDPICKED HERITAGE WEAVES</div>
              <div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:700;color:#FFFDFB;line-height:1.2;">Keerthana Collections</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 24px;font-size:15px;line-height:1.65;color:#3B232A;">
              ${innerHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#FCF7F2;border-top:1px solid #EFE3DB;padding:18px 24px;text-align:center;font-size:12px;line-height:1.6;color:#75645E;">
              <div style="font-weight:700;color:#800E30;">Keerthana Collections Boutique</div>
              <div>Bengaluru, Karnataka &bull; care@keerthanacollections.com</div>
              ${footerNote}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const DEFAULT_EMAIL_TEMPLATES: DefaultEmailTemplateSeed[] = [
  {
    templateKey: 'email_otp_verification',
    name: 'Email OTP Verification',
    category: 'auth',
    subject: 'Verify your Keerthana Collections account — Your 6-digit code',
    preheader: 'Use this one-time verification code to activate your Keerthana Collections account.',
    variablesJson: ['customerName', 'otpCode', 'expiryMinutes', 'brandName'],
    htmlBody: wrapBrandEmailLayout(
      'Verify Your Email',
      `<h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#800E30;">Verify Your Email Address</h2>
      <p style="margin:0 0 16px;">Namaste {{customerName}},</p>
      <p style="margin:0 0 18px;">Thank you for registering with <strong>{{brandName}}</strong>. Please enter the 6-digit verification code below to activate your account:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;">
        <tr>
          <td align="center" style="background-color:#FAEEE7;border:1px dashed #D4A15A;border-radius:12px;padding:18px;">
            <span style="font-family:Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#800E30;">{{otpCode}}</span>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 12px;font-size:13px;color:#6B535A;">This verification code expires in <strong>{{expiryMinutes}} minutes</strong>. For your security, never share this code with anyone.</p>
      <p style="margin:0;font-size:13px;color:#75645E;">If you did not initiate this signup, please disregard this email.</p>`
    ),
    textBody:
      'Namaste {{customerName}},\n\nYour {{brandName}} verification code is: {{otpCode}}\nThis code expires in {{expiryMinutes}} minutes. Never share this OTP with anyone.',
  },
  {
    templateKey: 'welcome_email',
    name: 'Welcome Email',
    category: 'transactional',
    subject: 'Welcome to Keerthana Collections — Your Timeless Drapes Journey Begins',
    preheader: 'Your account is verified. Enjoy handloom silk collections & curated boutique benefits.',
    variablesJson: ['customerName', 'exploreUrl', 'rewardPoints', 'brandName'],
    htmlBody: wrapBrandEmailLayout(
      'Welcome to Keerthana Collections',
      `<h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#800E30;">Welcome to the Keerthana Collections Family, {{customerName}}</h2>
      <p style="margin:0 0 14px;">Your account is now verified and active. Explore handwoven Kanchipuram silks, heirloom Banarasi weaves, and soft Chanderi drapes crafted for timeless celebrations.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FCF7F2;border:1px solid #E5D1BA;border-radius:12px;margin:0 0 20px;">
        <tr>
          <td style="padding:16px 18px;font-size:13.5px;">
            <strong style="color:#800E30;">Welcome Reward Credited:</strong> {{rewardPoints}} Keerthana Loyalty Points<br />
            <span style="color:#6B535A;">Track your orders, manage saved delivery addresses, and receive restock alerts directly from your account.</span>
          </td>
        </tr>
      </table>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="background-color:#800E30;border-radius:10px;">
            <a href="{{exploreUrl}}" style="display:inline-block;padding:12px 24px;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;">Explore Collections</a>
          </td>
        </tr>
      </table>`
    ),
    textBody:
      'Welcome to {{brandName}}, {{customerName}}!\nYour account is verified and you received {{rewardPoints}} welcome reward points.\nExplore our collections: {{exploreUrl}}',
  },
  {
    templateKey: 'password_reset',
    name: 'Forgot / Reset Password',
    category: 'auth',
    subject: 'Reset your Keerthana Collections password',
    preheader: 'Use this secure code or reset link within 30 minutes to update your password.',
    variablesJson: ['customerName', 'resetOtp', 'resetUrl', 'expiryMinutes', 'brandName'],
    htmlBody: wrapBrandEmailLayout(
      'Reset Your Password',
      `<h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#800E30;">Password Reset Request</h2>
      <p style="margin:0 0 14px;">Namaste {{customerName}},</p>
      <p style="margin:0 0 16px;">We received a request to reset your {{brandName}} password. Use the verification code below or click the reset button within <strong>{{expiryMinutes}} minutes</strong>:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;">
        <tr>
          <td align="center" style="background-color:#FAEEE7;border:1px dashed #D4A15A;border-radius:12px;padding:16px;">
            <span style="font-family:Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#800E30;">{{resetOtp}}</span>
          </td>
        </tr>
      </table>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;">
        <tr>
          <td style="background-color:#800E30;border-radius:10px;">
            <a href="{{resetUrl}}" style="display:inline-block;padding:12px 24px;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;">Reset Password Now</a>
          </td>
        </tr>
      </table>
      <p style="margin:0;font-size:13px;color:#75645E;">If you did not request a password change, you can safely ignore this email — your password will remain unchanged.</p>`
    ),
    textBody:
      'Namaste {{customerName}},\nUse reset code {{resetOtp}} or visit {{resetUrl}} within {{expiryMinutes}} minutes to reset your Keerthana Collections password.',
  },
  {
    templateKey: 'order_confirmation',
    name: 'Order Confirmation',
    category: 'transactional',
    subject: 'Order Confirmed #{{orderNumber}} — Thank you for shopping with Keerthana Collections',
    preheader: 'We have received your order #{{orderNumber}} and our weavers team is preparing it.',
    variablesJson: [
      'customerName',
      'orderNumber',
      'orderDate',
      'itemsHtml',
      'subtotal',
      'shippingCost',
      'discountAmount',
      'taxAmount',
      'totalAmount',
      'paymentMethod',
      'paymentStatus',
      'shippingAddress',
      'orderUrl',
    ],
    htmlBody: wrapBrandEmailLayout(
      'Order Confirmation',
      `<h2 style="margin:0 0 8px;font-family:Georgia,serif;font-size:22px;color:#800E30;">Thank You for Your Order, {{customerName}}!</h2>
      <p style="margin:0 0 16px;font-size:13.5px;color:#6B535A;">Order <strong>#{{orderNumber}}</strong> &bull; Placed on {{orderDate}}</p>
      <div style="margin:0 0 18px;">{{itemsHtml}}</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FCF7F2;border:1px solid #E5D1BA;border-radius:12px;margin:0 0 18px;">
        <tr><td style="padding:14px 16px;font-size:13px;">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">Subtotal: <strong>{{subtotal}}</strong></div>
          <div style="margin-bottom:4px;">Shipping: <strong>{{shippingCost}}</strong></div>
          <div style="margin-bottom:4px;">Discount: <strong>{{discountAmount}}</strong></div>
          <div style="margin-bottom:8px;">Tax (GST): <strong>{{taxAmount}}</strong></div>
          <div style="border-top:1px solid #E5D1BA;padding-top:8px;font-size:15px;color:#800E30;">Total: <strong>{{totalAmount}}</strong></div>
        </td></tr>
      </table>
      <p style="margin:0 0 8px;font-size:13px;"><strong>Payment:</strong> {{paymentMethod}} ({{paymentStatus}})</p>
      <p style="margin:0 0 18px;font-size:13px;"><strong>Shipping To:</strong> {{shippingAddress}}</p>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="background-color:#800E30;border-radius:10px;">
            <a href="{{orderUrl}}" style="display:inline-block;padding:12px 24px;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;">Track Your Order</a>
          </td>
        </tr>
      </table>`
    ),
    textBody:
      'Thank you for shopping with Keerthana Collections, {{customerName}}!\nOrder #{{orderNumber}} ({{orderDate}})\nTotal: {{totalAmount}} | Payment: {{paymentMethod}} ({{paymentStatus}})\nShipping To: {{shippingAddress}}\nTrack order: {{orderUrl}}',
  },
  {
    templateKey: 'order_status_shipping',
    name: 'Order Status & Shipping Update',
    category: 'transactional',
    subject: 'Order #{{orderNumber}} Update: {{orderStatus}}',
    preheader: 'Status update for your Keerthana Collections order #{{orderNumber}}.',
    variablesJson: [
      'customerName',
      'orderNumber',
      'orderStatus',
      'trackingNumber',
      'carrier',
      'estimatedLocation',
      'statusNote',
      'trackingUrl',
    ],
    htmlBody: wrapBrandEmailLayout(
      'Order Status Update',
      `<h2 style="margin:0 0 10px;font-family:Georgia,serif;font-size:22px;color:#800E30;">Order #{{orderNumber}} — {{orderStatus}}</h2>
      <p style="margin:0 0 16px;">Namaste {{customerName}}, here is the latest update on your Keerthana Collections order:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAEEE7;border:1px solid #E5C9BE;border-radius:12px;margin:0 0 18px;">
        <tr><td style="padding:16px 18px;font-size:13.5px;line-height:1.7;">
          <div><strong>Current Status:</strong> {{orderStatus}}</div>
          <div><strong>Carrier:</strong> {{carrier}}</div>
          <div><strong>Tracking / AWB:</strong> {{trackingNumber}}</div>
          <div><strong>Location:</strong> {{estimatedLocation}}</div>
          <div><strong>Note:</strong> {{statusNote}}</div>
        </td></tr>
      </table>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="background-color:#800E30;border-radius:10px;">
            <a href="{{trackingUrl}}" style="display:inline-block;padding:12px 24px;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;">View Live Order Status</a>
          </td>
        </tr>
      </table>`
    ),
    textBody:
      'Namaste {{customerName}},\nYour Keerthana Collections order #{{orderNumber}} status is now: {{orderStatus}}.\nCarrier: {{carrier}} | Tracking: {{trackingNumber}}\nLocation: {{estimatedLocation}}\nTrack online: {{trackingUrl}}',
  },
  {
    templateKey: 'promotional_announcement',
    name: 'Promotional & Announcement Email',
    category: 'promotional',
    subject: '{{campaignTitle}} — Keerthana Collections',
    preheader: '{{headline}}',
    variablesJson: ['campaignTitle', 'headline', 'bodyHtml', 'heroImageUrl', 'ctaLabel', 'ctaUrl', 'unsubscribeUrl', 'brandName'],
    htmlBody: wrapBrandEmailLayout(
      'Keerthana Collections Highlight',
      `<h2 style="margin:0 0 10px;font-family:Georgia,serif;font-size:24px;color:#800E30;">{{headline}}</h2>
      {{heroImageUrl}}
      <div style="margin:0 0 20px;font-size:14.5px;line-height:1.7;color:#3B232A;">{{bodyHtml}}</div>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="background-color:#800E30;border-radius:10px;">
            <a href="{{ctaUrl}}" style="display:inline-block;padding:12px 26px;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;">{{ctaLabel}}</a>
          </td>
        </tr>
      </table>`,
      `<div style="margin-top:8px;"><a href="{{unsubscribeUrl}}" style="color:#800E30;text-decoration:underline;">Unsubscribe from promotional emails</a></div>`
    ),
    textBody:
      '{{headline}}\n\n{{bodyHtml}}\n\nExplore now: {{ctaUrl}}\n\nUnsubscribe: {{unsubscribeUrl}}',
  },
];

export interface AutomatedEventSeed {
  eventKey: string;
  name: string;
  description: string;
  category: 'auth' | 'transactional' | 'promotional' | 'admin';
  inAppEnabled: boolean;
  emailEnabled: boolean;
  templateKey: string;
  notificationEventKey: string;
}

export const DEFAULT_AUTOMATED_EMAIL_RULES: AutomatedEventSeed[] = [
  {
    eventKey: 'customer_registration_otp',
    name: 'Customer Registration OTP',
    description: 'Sends a 6-digit one-time verification code when a customer signs up with email.',
    category: 'auth',
    inAppEnabled: false,
    emailEnabled: true,
    templateKey: 'email_otp_verification',
    notificationEventKey: 'account_verification',
  },
  {
    eventKey: 'account_verified_welcome',
    name: 'Account Verified / Welcome Email',
    description: 'Welcomes customer after email verification or first Google login with bonus loyalty points.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'welcome_email',
    notificationEventKey: 'account_created',
  },
  {
    eventKey: 'forgot_password_reset',
    name: 'Forgot Password / Reset Email',
    description: 'Delivers password reset OTP & secure link upon customer forgot-password request.',
    category: 'auth',
    inAppEnabled: false,
    emailEnabled: true,
    templateKey: 'password_reset',
    notificationEventKey: 'password_reset',
  },
  {
    eventKey: 'password_changed_confirmation',
    name: 'Password Changed Security Alert',
    description: 'Notifies customer immediately after password reset or update.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'password_reset',
    notificationEventKey: 'password_changed',
  },
  {
    eventKey: 'order_placed',
    name: 'Order Placed Confirmation',
    description: 'Sends itemized confirmation email & real-time in-app alert when checkout completes.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_confirmation',
    notificationEventKey: 'order_placed',
  },
  {
    eventKey: 'order_confirmed',
    name: 'Order Confirmed',
    description: 'Notifies customer when order is confirmed by boutique team.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'order_confirmed',
  },
  {
    eventKey: 'order_packed',
    name: 'Order Packed',
    description: 'Alerts customer when saree is quality checked and packed.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'order_packed',
  },
  {
    eventKey: 'order_shipped',
    name: 'Order Shipped / Dispatched',
    description: 'Dispatches AWB tracking number & courier information.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'order_shipped',
  },
  {
    eventKey: 'order_out_for_delivery',
    name: 'Order Out for Delivery',
    description: 'Alerts customer when courier is out for delivery.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'order_out_for_delivery',
  },
  {
    eventKey: 'order_delivered',
    name: 'Order Delivered',
    description: 'Confirms successful saree delivery and invites review.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'order_delivered',
  },
  {
    eventKey: 'order_cancelled',
    name: 'Order Cancelled',
    description: 'Confirms order cancellation to customer.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'order_cancelled',
  },
  {
    eventKey: 'return_requested',
    name: 'Return / Exchange Requested',
    description: 'Acknowledges customer return or exchange submission.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'return_requested',
  },
  {
    eventKey: 'return_approved_rejected',
    name: 'Return Approved / Rejected',
    description: 'Updates customer after concierge return review.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'return_status_updated',
  },
  {
    eventKey: 'refund_processed',
    name: 'Refund Processed',
    description: 'Notifies customer when refund status is marked refunded.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'refund_processed',
  },
  {
    eventKey: 'review_approved_rejected',
    name: 'Review Approved / Rejected',
    description: 'Informs customer about product review moderation outcome.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'review_moderated',
  },
  {
    eventKey: 'wishlist_back_in_stock',
    name: 'Wishlist Item Back in Stock',
    description: 'Alerts subscribers when an out-of-stock saree is restocked.',
    category: 'promotional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'promotional_announcement',
    notificationEventKey: 'stock_alert',
  },
  {
    eventKey: 'support_ticket_reply',
    name: 'Customer Support Reply',
    description: 'Delivers admin response to customer inquiry.',
    category: 'transactional',
    inAppEnabled: true,
    emailEnabled: true,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'support_reply',
  },
  {
    eventKey: 'admin_new_order',
    name: 'Admin: New Order Alert',
    description: 'Alerts store admin whenever a new order is placed.',
    category: 'admin',
    inAppEnabled: true,
    emailEnabled: false,
    templateKey: 'order_confirmation',
    notificationEventKey: 'admin_new_order',
  },
  {
    eventKey: 'admin_low_stock',
    name: 'Admin: Low Stock / Out of Stock Alert',
    description: 'Alerts admin when product stock hits low threshold.',
    category: 'admin',
    inAppEnabled: true,
    emailEnabled: false,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'admin_low_stock',
  },
  {
    eventKey: 'admin_new_return',
    name: 'Admin: New Return / Refund Request',
    description: 'Alerts admin when a customer opens a return/exchange.',
    category: 'admin',
    inAppEnabled: true,
    emailEnabled: false,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'admin_return_requested',
  },
  {
    eventKey: 'admin_new_support_ticket',
    name: 'Admin: New Contact / Support Message',
    description: 'Alerts admin on new customer concierge inquiries.',
    category: 'admin',
    inAppEnabled: true,
    emailEnabled: false,
    templateKey: 'order_status_shipping',
    notificationEventKey: 'admin_support_ticket',
  },
];
