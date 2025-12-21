# ============================================
# Zelda Backend - Production-Ready Dockerfile
# ============================================

# Use specific Node.js LTS version for reproducibility
FROM node:18-alpine

# Install security updates and wget for healthcheck
RUN apk update && apk upgrade --no-cache && apk add --no-cache wget

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Set working directory
WORKDIR /app

# Copy package files first (for better layer caching)
COPY package*.json ./

# Install production dependencies only
# Using npm install since package-lock.json may not exist
RUN npm install --omit=dev && npm cache clean --force

# Copy application code with correct ownership
COPY --chown=nodejs:nodejs . .

# Switch to non-root user
USER nodejs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Start application
CMD ["node", "server.js"]
