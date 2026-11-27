// EventBridge -> this Lambda -> app endpoint -> SNS email.
// Runs outside the VPC, so it asks the app for the alert list instead of touching the private database.
const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');
const sns = new SNSClient({});

exports.handler = async () => {
  const res = await fetch(`${process.env.APP_URL}/api/internal/check-alerts`, {
    headers: { 'x-internal-token': process.env.INTERNAL_TOKEN },
  });
  if (!res.ok) throw new Error(`App returned ${res.status}`);
  const { low_stock, expiring, expiry_window_days } = await res.json();
  if (!low_stock.length && !expiring.length) return { sent: false };

  const lines = [];
  if (low_stock.length) {
    lines.push('LOW STOCK', ...low_stock.map((p) => `- ${p.name} (${p.sku}): ${p.quantity} left, reorder at ${p.reorder_level}`), '');
  }
  if (expiring.length) {
    lines.push(`EXPIRING WITHIN ${expiry_window_days} DAYS`, ...expiring.map((p) => `- ${p.name} (${p.sku}): ${p.quantity} units, expires ${p.expiry_date}`));
  }
  await sns.send(new PublishCommand({
    TopicArn: process.env.SNS_TOPIC_ARN,
    Subject: 'SmartMart stock alerts',
    Message: lines.join('\n'),
  }));
  return { sent: true };
};
