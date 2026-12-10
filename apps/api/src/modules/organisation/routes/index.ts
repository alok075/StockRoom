import { Router } from 'express';
import { companyRouter } from './company.routes.js';
import { employeeRouter } from './employee.routes.js';
import { locationRouter } from './location.routes.js';
import { roleRouter } from './role.routes.js';
import { siteRouter } from './site.routes.js';

export const organisationRouter = Router();

organisationRouter.use('/companies', companyRouter);
organisationRouter.use('/sites', siteRouter);
organisationRouter.use('/locations', locationRouter);
organisationRouter.use('/employees', employeeRouter);
organisationRouter.use('/roles', roleRouter);
