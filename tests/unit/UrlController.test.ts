import { UrlController } from '../../src/controllers/UrlController';
import { Request, Response } from 'express';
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

describe('UrlController', () => {
  let controller: UrlController;
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let responseObject: any;

  beforeEach(() => {
    jest.clearAllMocks();
    
    controller = new UrlController();
    mockRequest = {};
    responseObject = {};
    
    mockResponse = {
      status: jest.fn(() => mockResponse),
      json: jest.fn((obj) => {
        responseObject = obj;
        return mockResponse;
      })
    } as Partial<Response>;
  });

  describe('getUrls', () => {
    it('should return empty list when no URLs are stored', async () => {
      await controller.getUrls(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        message: 'No URLs in the list',
        data: [],
        count: 0
      });
    });

    it('should fetch and return content for stored URLs', async () => {
      // First add some URLs
      mockRequest.body = { urls: ['https://lala.com'] };
      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      // Mock axios response
      mockAxiosInstance.get.mockResolvedValue({
        data: '<html>Example</html>',
        status: 200,
        headers: { 'content-type': 'text/html' }
      });

      // Reset response mock for the get test
      responseObject = {};
      
      await controller.getUrls(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        message: 'Processed 1 URLs',
        data: [{
          url: 'https://lala.com',
          status: 'success',
          content: '<html>Example</html>',
          statusCode: 200,
          headers: { 'content-type': 'text/html' }
        }],
        count: 1
      });
    });

    it('should handle errors when fetching URLs', async () => {
      // Add URL first
      mockRequest.body = { urls: ['https://error.com'] };
      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      // Mock axios to reject
      mockAxiosInstance.get.mockRejectedValue(new Error('Network error'));

      // Reset for get test
      responseObject = {};
      
      await controller.getUrls(mockRequest as Request, mockResponse as Response);

      expect(responseObject.success).toBe(true);
      expect(responseObject.data[0].status).toBe('error');
      expect(responseObject.data[0].error).toContain('Network error');
    });
  });

  describe('postUrls', () => {
    it('should add valid URLs to the list', async () => {
      mockRequest.body = { 
        urls: ['https://lala.com', 'http://kuku.com'] 
      };

      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(responseObject).toMatchObject({
        success: true,
        message: 'Processed 2 URLs',
        data: {
          addedUrls: ['https://lala.com', 'http://kuku.com'],
          existingUrls: []
        },
        totalUrls: 2
      });
    });

    it('should handle single URL string', async () => {
      mockRequest.body = { urls: 'https://lala.com' };

      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(responseObject.data.addedUrls).toEqual(['https://lala.com']);
    });

    it('should reject invalid URLs', async () => {
      mockRequest.body = { 
        urls: ['invalid-url', 'blabla://nothttp.com'] 
      };

      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(responseObject).toMatchObject({
        success: false,
        message: 'url must start with http:// or https://',
        invalidUrls: ['invalid-url', 'blabla://nothttp.com']
      });
    });

    it('should handle missing URLs in request body', async () => {
      mockRequest.body = {};

      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(responseObject).toMatchObject({
        success: false,
        message: 'No urls found in request body'
      });
    });


    it('should handle mixed valid/duplicate URLs', async () => {
      // Add first URL
      mockRequest.body = { urls: ['https://first.com'] };
      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      // Add mix of new and existing
      mockRequest.body = { 
        urls: ['https://first.com', 'https://second.com'] 
      };
      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      expect(responseObject.data.addedUrls).toEqual(['https://second.com']);
      expect(responseObject.data.existingUrls).toEqual(['https://first.com']);
      expect(responseObject.totalUrls).toBe(2);
    });

    it('should handle server errors gracefully', async () => {
      // Mock an error in the controller logic by making body access fail
      mockRequest = { 
        get body() { 
          throw new Error('Request parsing error'); 
        } 
      };

      await controller.postUrls(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(responseObject).toMatchObject({
        success: false,
        message: 'Internal server error',
        error: 'Request parsing error'
      });
    });
  });
});