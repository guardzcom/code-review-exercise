import { Request, Response } from 'express';
import axios, { AxiosInstance } from 'axios';

interface urlGetResult {
    content: any,
    statusCode: number,
    headers: any
};


export class UrlController {
    private urlsList: string[];
    private axiosClient: AxiosInstance;

    constructor(){
        
        this.urlsList = [];

        this.axiosClient = axios.create({
            maxRedirects: 5, //handle the url redirect
            timeout: 30000
        });

        // Setup axios interceptors for logging
        this.setUpAxionclientInterseptores();
    }

    
    private setUpAxionclientInterseptores(): void {
        this.axiosClient.interceptors.request.use(config => {
            console.log(`\t${config.url}`);
            return config;
        });

        this.axiosClient.interceptors.response.use(
            response => {
                console.log(`Success: ${response.config.url}, status: ${response.status}`);
                return response;
            },
            error => {
                console.log(`Failed: ${error.config?.url}, error: ${error.message}`);
                return Promise.reject(error);
            }
        );
    }

    /**
     * fetch the stored urls 
     * @param req the req of express endpoint
     * @param res the res of express endpoint
     * @returns return the data from the stored url
     */
    public async getUrls(req: Request, res: Response): Promise<void> {
        console.log(`GET /urls, amount: ${this.urlsList.length}`);
        
        try {
            if (this.urlsList.length === 0) {
                res.json({
                    success: true,
                    message: 'No URLs in the list',
                    data: [],
                    count: 0
                });
                return;
            }

            const results = await Promise.allSettled(
                this.urlsList.map(url => this.getSingleUrl(url))
            );
            const processedResults = results.map((result, index) => {
                const url = this.urlsList[index];
          
                if (result.status === 'fulfilled') {
                    return {
                        url,
                        status: 'success',
                        ...result.value
                    };
                } else {
                    return {
                        url,
                        status: 'error',
                        error: result.reason.message || String(result.reason)
                    };
                }
            });

            res.json({
                success: true,
                message: `Processed ${processedResults.length} URLs`,
                data: processedResults,
                count: processedResults.length
            });

        } catch (error) {
            console.error('Error in getUrls:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error instanceof Error ? error.message : 'Unknown error'
            });
        }
    }
    


    private async getSingleUrl(url: string): Promise<urlGetResult>{

        try{
            const response = await this.axiosClient.get(url)
            return {
                content: response.data,
                statusCode: response.status,
                headers: response.headers,
            };
        } catch(e: any){
            throw new Error(`Failed to fetch ${url}: ${e.message}`);
        }
    }


    /**
     * post urls for later fetch
     * @param req express req, should have a list of urls on req.body 
     * @param res the response to the client
     * @returns return 20x if urls uploaded successfully
     */
    public async postUrls(req: Request, res: Response): Promise<void> {
        console.log('POST /urls');
        try {
            const { urls } = req.body;
            
            let urlsToAdd: string[] = [];
            
            if (urls && Array.isArray(urls)) {
                urlsToAdd = urls;
            } else if (urls && typeof urls === 'string') {
                urlsToAdd = [urls];
            } else {
                console.log('No urls found in request body');
                res.status(400).json({
                    success: false,
                    message: 'No urls found in request body'    
                });
                return;
            }

            const urlRegex = /^https?:\/\/.+/;
            const invalidUrls: string[] = [];
            const validUrls: string[] = [];

            urlsToAdd.forEach(urlToCheck => {
                if (typeof urlToCheck === 'string' && urlRegex.test(urlToCheck)) {
                    validUrls.push(urlToCheck);
                } else {
                    //ignore invalid urls
                    invalidUrls.push(urlToCheck);
                }
            });

            // Check invalid URLs
            if (invalidUrls.length > 0) {
                console.log(`url must start with http:// or https://`);
                res.status(400).json({
                    success: false,
                    message: 'url must start with http:// or https://',
                    invalidUrls: invalidUrls
                });
                return;
            }


            const addedUrls: string[] = [];
            const existingUrls: string[] = [];

            validUrls.forEach(urlToAdd => {
                // cehck for duplicate urls
                if (!this.urlsList.includes(urlToAdd)) {
                    this.urlsList.push(urlToAdd);
                    addedUrls.push(urlToAdd);
                } else {
                    existingUrls.push(urlToAdd);
                }
            });

            res.status(201).json({
                success: true,
                message: `Processed ${validUrls.length} URLs`,
                data: {
                    addedUrls: addedUrls,
                    existingUrls: existingUrls,
                },
                totalUrls: this.urlsList.length
            });

        } catch (error) {
            console.error('Couldn\'t postUrls:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error instanceof Error ? error.message : 'Unknown error'
            });
        }
    }

}
