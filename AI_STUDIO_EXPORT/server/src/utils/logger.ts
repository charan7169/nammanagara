import winston from 'winston';

const isProduction = process.env.NODE_ENV === 'production';

const logFormat = winston.format.combine(
  winston.format.errors({ stack: true }),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    const metaKeys = Object.keys(meta);
    const metaString = metaKeys.length > 0 ? ` ${JSON.stringify(meta)}` : '';
    const logBody = stack ? `${message}\n${stack}` : `${message}`;
    return `[${timestamp}] ${level}: ${logBody}${metaString}`;
  })
);

export const logger = winston.createLogger({
  level: isProduction ? 'warn' : 'info',
  format: logFormat,
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize({ all: true }),
        logFormat
      ),
    }),
  ],
  exitOnError: false,
});

export default logger;
