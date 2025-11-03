import request from 'supertest';
import express, { Application } from 'express';
import { Router } from 'express';
import { UrlController } from '../../src/controllers/UrlController';
import axios from 'axios';

// Mock axios before importing anything that uses it
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockAxiosInstance = {
  get: jest.fn(),
  interceptors: {
    request: { use: jest.fn() },
    response: { use: jest.fn() }
  }
};

mockedAxios.create.mockReturnValue(mockAxiosInstance as any);

// Create test app with fresh controller instance
const createTestApp = (): Application => {
  const app: Application = express();
  app.use(express.json());
  
  // Create routes inline to avoid import issues
  const router = Router();
  const urlController = new UrlController();
  
  router.get('/', (req, res) => urlController.getUrls(req, res));
  router.post('/', (req, res) => urlController.postUrls(req, res));
  
  app.use('/urls', router);
  return app;
};

describe('E2E API Tests', () => {
  let app: Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = createTestApp();
  });

  describe('POST /urls', () => {
    it('should add URLs successfully', async () => {
      const response = await request(app)
        .post('/urls')
        .send({ urls: ['https://example.com', 'http://test.com'] })
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        message: 'Processed 2 URLs',
        data: {
          addedUrls: ['https://example.com', 'http://test.com'],
          existingUrls: []
        },
        totalUrls: 2
      });
    });

    it('should handle single URL string', async () => {
      const response = await request(app)
        .post('/urls')
        .send({ urls: 'https://single.com' })
        .expect(201);

      expect(response.body.data.addedUrls).toEqual(['https://single.com']);
    });

    it('should reject invalid URLs', async () => {
      const response = await request(app)
        .post('/urls')
        .send({ urls: ['invalid-url', 'not-a-url'] })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        message: 'url must start with http:// or https://',
        invalidUrls: ['invalid-url', 'not-a-url']
      });
    });

    it('should return error when no URLs provided', async () => {
      const response = await request(app)
        .post('/urls')
        .send({})
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        message: 'No urls found in request body'
      });
    });

    it('should handle duplicate URLs', async () => {
      // Add URLs first time
      await request(app)
        .post('/urls')
        .send({ urls: ['https://duplicate.com'] })
        .expect(201);

      // Try to add same URL again
      const response = await request(app)
        .post('/urls')
        .send({ urls: ['https://duplicate.com', 'https://new.com'] })
        .expect(201);

      expect(response.body.data.existingUrls).toEqual(['https://duplicate.com']);
      expect(response.body.data.addedUrls).toEqual(['https://new.com']);
    });
  });

  describe('GET /urls', () => {
    it('should return empty list when no URLs stored', async () => {
      const response = await request(app)
        .get('/urls')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: 'No URLs in the list',
        data: [],
        count: 0
      });
    });

    it('should fetch stored URLs and return their content', async () => {
      // Add URLs first
      await request(app)
        .post('/urls')
        .send({ urls: ['https://example.com'] })
        .expect(201);

      // Mock axios response
      mockAxiosInstance.get.mockResolvedValue({
        data: '<html><body>Example Content</body></html>',
        status: 200,
        headers: { 
          'content-type': 'text/html',
          'content-length': '100'
        }
      });

      const response = await request(app)
        .get('/urls')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: 'Processed 1 URLs',
        data: [{
          url: 'https://example.com',
          status: 'success',
          content: '<html><body>Example Content</body></html>',
          statusCode: 200,
          headers: {
            'content-type': 'text/html',
            'content-length': '100'
          }
        }],
        count: 1
      });

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('https://example.com');
    });

    it('should handle failed URL fetches gracefully', async () => {
      // Add URLs first
      await request(app)
        .post('/urls')
        .send({ urls: ['https://failing.com'] })
        .expect(201);

      // Mock axios to reject
      mockAxiosInstance.get.mockRejectedValue(new Error('Connection timeout'));

      const response = await request(app)
        .get('/urls')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data[0]).toMatchObject({
        url: 'https://failing.com',
        status: 'error',
        error: expect.stringContaining('Connection timeout')
      });
    });

    it('should handle multiple URLs with mixed success/failure', async () => {
      // Add multiple URLs
      await request(app)
        .post('/urls')
        .send({ 
          urls: ['https://success.com', 'https://failure.com'] 
        })
        .expect(201);

      // Mock different responses for different URLs
      mockAxiosInstance.get
        .mockResolvedValueOnce({
          data: 'Success content',
          status: 200,
          headers: {}
        })
        .mockRejectedValueOnce(new Error('Failed request'));

      const response = await request(app)
        .get('/urls')
        .expect(200);

      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].status).toBe('success');
      expect(response.body.data[1].status).toBe('error');
    });
  });

  describe('Full Workflow E2E', () => {
    it('should handle complete POST then GET workflow', async () => {
      // Step 1: POST some URLs
      const postResponse = await request(app)
        .post('/urls')
        .send({ 
          urls: [
            'https://github.com',
            'https://stackoverflow.com',
            'invalid-url'  // This should be rejected
          ] 
        });

      // Should reject the invalid URL
      expect(postResponse.status).toBe(400);
      expect(postResponse.body.invalidUrls).toEqual(['invalid-url']);

      // Step 2: POST valid URLs only
      const validPostResponse = await request(app)
        .post('/urls')
        .send({ 
          urls: [
            'https://github.com',
            'https://stackoverflow.com'
          ] 
        })
        .expect(201);

      expect(validPostResponse.body.data.addedUrls).toHaveLength(2);

      // Step 3: Mock axios responses
      mockAxiosInstance.get
        .mockImplementationOnce(() => Promise.resolve({
          data: '{"name": "GitHub"}',
          status: 200,
          headers: { 'content-type': 'application/json' }
        }))
        .mockImplementationOnce(() => Promise.resolve({
          data: '<html>Stack Overflow</html>',
          status: 200,
          headers: { 'content-type': 'text/html' }
        }));

      // Step 4: GET the URLs and verify content
      const getResponse = await request(app)
        .get('/urls')
        .expect(200);

      expect(getResponse.body.success).toBe(true);
      expect(getResponse.body.count).toBe(2);
      expect(getResponse.body.data).toHaveLength(2);

      // Verify both URLs were fetched successfully
      getResponse.body.data.forEach((result: any) => {
        expect(result.status).toBe('success');
        expect(result.statusCode).toBe(200);
        expect(['https://github.com', 'https://stackoverflow.com']).toContain(result.url);
      });
    });
  });
});