# ============================================
# Zelda Frontend - Development Dockerfile
# ============================================

FROM node:18-alpine

# Install security updates
RUN apk update && apk upgrade --no-cache

WORKDIR /app

# Copy package files first (for better layer caching)
COPY package*.json ./

# Install dependencies
# Using npm install since package-lock.json may not exist
RUN npm install && npm cache clean --force

# Copy application code
COPY . .

EXPOSE 3000

# Development server
CMD ["npm", "start"]
