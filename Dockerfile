FROM node:latest

# Set working directory
WORKDIR /usr/src/app

# Copy package files first for better Docker layer caching
COPY package*.json ./

# Install dependencies
RUN npm i

# Copy source code
COPY . .

# Build the TypeScript application
RUN npm run build

EXPOSE 8080

CMD ["npm", "start"]